import crypto from 'node:crypto';
import {
  requireAuth,
  requireRoles,
  serializePublicUser,
  signToken,
  verifyPassword,
} from '../auth.mjs';
import { getClientIp, HttpError, readJsonBody, sendError, sendJson } from '../httpUtils.mjs';
import { createRateLimiter } from '../rateLimit.mjs';
import { hashPassword } from '../seed.mjs';
import { isValidEmail, normalizeAndValidatePhone, sanitizeText } from '../validation.mjs';
import { msg91OtpProvider } from '../msg91.mjs';

const requestIpLimit = createRateLimiter({ windowMs: 60 * 60 * 1000, maxRequests: 20 });
const requestPhoneLimit = createRateLimiter({ windowMs: 60 * 60 * 1000, maxRequests: 3 });
const verifyIpLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 30 });
const verifyPhoneLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 10 });
const adminLoginLimit = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 10 });
const dummyPasswordHash = hashPassword(crypto.randomBytes(48).toString('hex'));

function rateLimitResponse(req, res, limiters, keys) {
  for (let index = 0; index < limiters.length; index += 1) {
    const result = limiters[index](keys[index]);
    if (!result.allowed) {
      sendError(
        res,
        429,
        'RATE_LIMITED',
        'Too many authentication attempts. Please wait before trying again.',
        undefined,
        { 'Retry-After': String(result.retryAfterSeconds) }
      );
      return false;
    }
  }
  return true;
}

function readIdentity(body) {
  const name = sanitizeText(body.name, 100);
  const email = sanitizeText(body.email, 150).toLowerCase();
  const phoneCheck = normalizeAndValidatePhone(body.phone);
  const fieldErrors = {};
  if (name.length < 2) fieldErrors.name = 'Full name must be at least 2 characters.';
  if (!isValidEmail(email)) fieldErrors.email = 'Please enter a valid email address.';
  if (!phoneCheck.valid) fieldErrors.phone = phoneCheck.error;
  if (Object.keys(fieldErrors).length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Please check your details.', fieldErrors);
  }
  return { name, email, phone: phoneCheck.normalized };
}

function otpRateLimit(req, res, phone, stage) {
  const ip = getClientIp(req);
  const phoneKey = phone.replace(/\D/g, '');
  if (stage === 'request') {
    return rateLimitResponse(
      req,
      res,
      [requestIpLimit, requestPhoneLimit],
      [`${ip}:request`, `${phoneKey}:request`]
    );
  }
  return rateLimitResponse(
    req,
    res,
    [verifyIpLimit, verifyPhoneLimit],
    [`${ip}:verify`, `${phoneKey}:verify`]
  );
}

export async function handleAuthRoutes(
  req,
  res,
  pathname,
  {
    db,
    otpProvider = msg91OtpProvider,
    adminCredentials = {
      email: process.env.STAYNEST_ADMIN_EMAIL,
      password: process.env.STAYNEST_ADMIN_PASSWORD,
    },
  }
) {
  if (req.method === 'POST' && pathname === '/api/auth/otp/request') {
    const body = await readJsonBody(req);
    const purpose = sanitizeText(body.purpose, 20).toLowerCase();
    if (!['login', 'register'].includes(purpose)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'A valid authentication purpose is required.');
    }

    const identity = readIdentity(body);
    if (purpose === 'register' && !['buyer', 'seller'].includes(body.role)) {
      throw new HttpError(403, 'ROLE_FORBIDDEN', 'Only Buyer and Seller accounts can register.');
    }
    if (!otpRateLimit(req, res, identity.phone, 'request')) return true;

    await otpProvider.request(identity.phone);
    sendJson(res, 200, {
      message: 'If these details are eligible, a verification code has been sent to your mobile.',
    });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/otp/verify') {
    const body = await readJsonBody(req);
    const purpose = sanitizeText(body.purpose, 20).toLowerCase();
    if (!['login', 'register'].includes(purpose)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'A valid authentication purpose is required.');
    }
    const identity = readIdentity(body);
    const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
    if (!/^\d{4,8}$/.test(otp)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Enter the verification code sent to your mobile.');
    }
    if (purpose === 'register' && !['buyer', 'seller'].includes(body.role)) {
      throw new HttpError(403, 'ROLE_FORBIDDEN', 'Only Buyer and Seller accounts can register.');
    }
    if (!otpRateLimit(req, res, identity.phone, 'verify')) return true;

    if (!(await otpProvider.verify(identity.phone, otp))) {
      throw new HttpError(401, 'INVALID_OTP', 'The verification code is invalid or expired.');
    }

    let row;
    if (purpose === 'register') {
      const emailExists = db
        .prepare('SELECT id FROM users WHERE lower(email) = ?')
        .get(identity.email);
      const phoneExists = db
        .prepare('SELECT id FROM users WHERE phone = ? AND is_active = 1')
        .get(identity.phone);
      if (emailExists || phoneExists) {
        throw new HttpError(409, 'ACCOUNT_EXISTS', 'An account already exists for these details. Sign in instead.');
      }

      const role = body.role;
      const city = sanitizeText(body.city || 'Mumbai', 60) || 'Mumbai';
      const id = `USR-${role.toUpperCase()}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
      const nowIso = new Date().toISOString();
      db.prepare(`
        INSERT INTO users (id, name, email, phone, password_hash, role, city, verified, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
      `).run(
        id,
        identity.name,
        identity.email,
        identity.phone,
        hashPassword(crypto.randomBytes(48).toString('hex')),
        role,
        city,
        nowIso
      );
      row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      const user = serializePublicUser(row);
      sendJson(res, 201, { user, token: signToken(user) });
      return true;
    }

    row = db
      .prepare(`
        SELECT * FROM users
        WHERE lower(name) = lower(?) AND lower(email) = ? AND phone = ?
          AND role IN ('buyer', 'seller') AND is_active = 1
      `)
      .get(identity.name, identity.email, identity.phone);
    if (!row) {
      throw new HttpError(401, 'INVALID_IDENTITY', 'The supplied name, email, and mobile number do not match an account.');
    }

    const user = serializePublicUser(row);
    sendJson(res, 200, { user, token: signToken(user) });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/admin-login') {
    const ip = getClientIp(req);
    if (!rateLimitResponse(req, res, [adminLoginLimit], [`${ip}:admin`])) return true;
    const body = await readJsonBody(req);
    const email = sanitizeText(body.email, 150).toLowerCase();
    const password = typeof body.password === 'string' ? body.password.slice(0, 256) : '';
    if (!isValidEmail(email) || !password) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Valid administrator credentials are required.');
    }
    if (
      typeof adminCredentials?.email !== 'string' ||
      typeof adminCredentials?.password !== 'string' ||
      adminCredentials.password.length < 16
    ) {
      throw new HttpError(
        503,
        'ADMIN_AUTH_NOT_CONFIGURED',
        'Administrator access is not configured on this server.'
      );
    }

    const row = db
      .prepare("SELECT * FROM users WHERE lower(email) = ? AND role = 'admin' AND is_active = 1")
      .get(email);
    const passwordValid = verifyPassword(password, row?.password_hash || dummyPasswordHash);
    if (
      email !== adminCredentials.email.trim().toLowerCase() ||
      !row ||
      !passwordValid
    ) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid administrator email or password.');
    }

    const user = serializePublicUser(row);
    sendJson(res, 200, { user, token: signToken(user) });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = requireAuth(req, db);
    sendJson(res, 200, { user });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/employees') {
    const user = requireAuth(req, db);
    requireRoles(user, ['admin']);

    const rows = db
      .prepare(
        `SELECT id, name, email, phone, role, city, agency_name
         FROM users
         WHERE role = 'employee' AND is_active = 1
         ORDER BY name ASC`
      )
      .all();

    sendJson(res, 200, {
      employees: rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        city: r.city,
        department: r.agency_name || 'Lead Advisory Desk',
      })),
    });
    return true;
  }

  return false;
}
