import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HttpError } from './httpUtils.mjs';

function resolveSecret() {
  if (process.env.STAYNEST_AUTH_SECRET && process.env.STAYNEST_AUTH_SECRET.length >= 16) {
    return process.env.STAYNEST_AUTH_SECRET;
  }
  const dbPath = process.env.STAYNEST_DB_PATH || path.resolve(process.cwd(), 'server', 'data', 'staynest.db');
  if (dbPath === ':memory:') {
    return 'staynest-in-memory-test-secret-key-2026';
  }
  const secretPath = path.join(path.dirname(dbPath), '.auth_secret');
  try {
    if (fs.existsSync(secretPath)) {
      return fs.readFileSync(secretPath, 'utf8').trim();
    }
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const AUTH_SECRET = resolveSecret();

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

export function signToken(user, ttlSeconds = 60 * 60 * 24) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      role: user.role,
      iat: nowSec,
      exp: nowSec + ttlSeconds,
      ver: 2,
    })
  );
  const sig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(base64UrlDecode(payload));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!decoded.sub || decoded.ver !== 2 || typeof decoded.exp !== 'number' || decoded.exp < nowSec) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function serializePublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    city: row.city,
    ...(row.agency_name ? { agencyName: row.agency_name } : {}),
    ...(row.rera_license ? { reraLicense: row.rera_license } : {}),
    verified: Boolean(row.verified),
  };
}

export function authenticateRequest(req, db) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = verifyToken(token);
  if (!decoded) return null;

  const user = db
    .prepare(
      `SELECT id, name, email, phone, role, city, agency_name, rera_license, verified, is_active
       FROM users WHERE id = ? AND is_active = 1`
    )
    .get(decoded.sub);

  return user ? serializePublicUser(user) : null;
}

export function requireAuth(req, db) {
  const user = authenticateRequest(req, db);
  if (!user) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Authentication is required to access this resource.');
  }
  return user;
}

export function requireRoles(user, allowedRoles) {
  if (!user) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Authentication is required.');
  }
  if (!allowedRoles.includes(user.role)) {
    throw new HttpError(
      403,
      'FORBIDDEN',
      `Your role (${user.role}) does not have permission to perform this action.`
    );
  }
}

export function generateConfirmationToken() {
  return crypto.randomBytes(20).toString('hex');
}
