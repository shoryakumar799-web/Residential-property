import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { serializePublicUser, signToken } from '../auth.mjs';
import { createApp } from '../index.mjs';

const ADMIN_CREDENTIALS = {
  email: 'admin@example.invalid',
  password: 'Test-only-admin-password-2026!',
};

async function startTestServer({ otpProvider } = {}) {
  const { server, db } = createApp({
    dbPath: ':memory:',
    otpProvider: otpProvider || {
      request: async () => {},
      verify: async (_phone, otp) => otp === '246810',
    },
    adminCredentials: ADMIN_CREDENTIALS,
  });
  const handler = server.listeners('request')[0];
  return {
    handler,
    db,
    close: async () => {
      db.close();
    },
  };
}

function tokenFor(srv, userId) {
  const row = srv.db.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1').get(userId);
  return signToken(serializePublicUser(row));
}

async function api(srv, path, { method = 'GET', token, body } = {}) {
  const reqStream = new PassThrough();
  const req = new http.IncomingMessage(reqStream);
  req.method = method;
  req.url = path;
  req.headers = {
    host: 'localhost',
    ...(body ? { 'content-type': 'application/json' } : {}),
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };

  let raw = '';
  const headersMap = new Map();
  let statusCode = 200;

  const res = new http.ServerResponse(req);
  res.writeHead = (code, hdrs = {}) => {
    statusCode = code;
    Object.entries(hdrs).forEach(([k, v]) => headersMap.set(k.toLowerCase(), String(v)));
    return res;
  };
  res.setHeader = (k, v) => {
    headersMap.set(k.toLowerCase(), String(v));
  };
  res.write = (chunk) => {
    raw += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
    return true;
  };

  const done = new Promise((resolve, reject) => {
    res.end = (chunk) => {
      if (chunk) {
        raw += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      }
      let json = null;
      try {
        json = raw ? JSON.parse(raw) : null;
      } catch {
        json = raw;
      }
      resolve({
        status: statusCode,
        headers: {
          get: (k) => headersMap.get(k.toLowerCase()) || null,
        },
        data: json,
        raw,
      });
      return res;
    };

    Promise.resolve(srv.handler(req, res)).catch(reject);
    if (body) {
      req.push(JSON.stringify(body));
    }
    req.push(null);
  });

  return done;
}

test('Buyer inquiry submission captures DB property context, validates inputs, prevents duplicates, and protects confirmation receipt', async () => {
  const srv = await startTestServer();
  try {
    // 1. Validation failures
    const bad = await api(srv, '/api/inquiries', {
      method: 'POST',
      body: {
        propertyId: 'SN-MUM-101',
        buyerName: 'A',
        buyerPhone: '12345',
        buyerEmail: 'not-an-email',
        inquiryType: 'Invalid Type',
        preferredDateTime: '2020-01-01T10:00:00.000Z',
        financingStatus: 'Crypto',
      },
    });
    assert.equal(bad.status, 400);
    assert.ok(bad.data.error.fieldErrors.buyerName);
    assert.ok(bad.data.error.fieldErrors.buyerPhone);
    assert.ok(bad.data.error.fieldErrors.buyerEmail);
    assert.ok(bad.data.error.fieldErrors.inquiryType);
    assert.ok(bad.data.error.fieldErrors.preferredDateTime);
    assert.ok(bad.data.error.fieldErrors.financingStatus);

    // 2. Successful submission with tampered client price/role/status fields (must be ignored by server)
    const future = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const created = await api(srv, '/api/inquiries', {
      method: 'POST',
      body: {
        propertyId: 'SN-MUM-101',
        buyerName: 'Riya Kapoor',
        buyerPhone: '9820199887',
        buyerEmail: 'riya.kapoor@example.in',
        inquiryType: 'Schedule a Site Visit',
        preferredDateTime: future,
        financingStatus: 'Home Loan Required',
        notes: 'Interested in sea-facing duplex viewings.',
        listedPrice: 1, // Tampered!
        leadStatus: 'Closed', // Tampered!
        assignedEmployeeId: 'EMP-01', // Tampered!
      },
    });
    assert.equal(created.status, 201);
    assert.ok(created.data.referenceId.startsWith('SNQ-'));
    assert.ok(created.data.confirmationToken);
    assert.equal(created.data.propertyTitle, 'The Arabian Horizon Duplex Penthouse');
    assert.equal(created.data.assignedEmployeeId, undefined);

    // 3. Duplicate submission prevention within 5-minute window
    const dup = await api(srv, '/api/inquiries', {
      method: 'POST',
      body: {
        propertyId: 'SN-MUM-101',
        buyerName: 'Riya Kapoor',
        buyerPhone: '+91 98201 99887',
        inquiryType: 'Schedule a Site Visit',
        financingStatus: 'Home Loan Required',
      },
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error.code, 'DUPLICATE_INQUIRY');

    // 4. Confirmation lookup requires valid token
    const missingToken = await api(
      srv,
      `/api/inquiries/${created.data.referenceId}/confirmation`
    );
    assert.equal(missingToken.status, 403);

    const validConfirm = await api(
      srv,
      `/api/inquiries/${created.data.referenceId}/confirmation?token=${created.data.confirmationToken}`
    );
    assert.equal(validConfirm.status, 200);
    assert.equal(validConfirm.data.referenceId, created.data.referenceId);
    assert.equal(validConfirm.data.buyerPhone, undefined);
    assert.equal(validConfirm.data.notes, undefined);

    // 5. Verify DB stored real property price (185000000), not tampered 1, and status New
    const adminAuth = await api(srv, '/api/auth/admin-login', {
      method: 'POST',
      body: ADMIN_CREDENTIALS,
    });
    const detail = await api(srv, `/api/inquiries/${created.data.id}`, {
      token: adminAuth.data.token,
    });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.lead.listedPrice, 185000000);
    assert.equal(detail.data.lead.leadStatus, 'New');
    assert.equal(detail.data.lead.assignedEmployeeId, null);
    assert.equal(detail.data.lead.buyerPhone, '+91 98201 99887');
  } finally {
    await srv.close();
  }
});

test('Public property APIs never expose buyer inquiries, phone numbers, emails, or internal comments', async () => {
  const srv = await startTestServer();
  try {
    const listRes = await api(srv, '/api/properties');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.raw.includes('98204 11223'), false);
    assert.equal(listRes.raw.includes('CMT-901'), false);

    const detailRes = await api(srv, '/api/properties/SN-MUM-101');
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.raw.includes('INQ-501'), false);
    assert.equal(detailRes.raw.includes('aarav.singhania@example.invalid'), false);
  } finally {
    await srv.close();
  }
});

test('RBAC strictly enforces employee lead isolation, claim/status flow, and admin-only actions', async () => {
  const srv = await startTestServer();
  try {
    // 1. Unauthenticated blocked
    const unauthLeads = await api(srv, '/api/inquiries');
    assert.equal(unauthLeads.status, 401);

    const unauthComments = await api(srv, '/api/inquiries/INQ-503/comments');
    assert.equal(unauthComments.status, 401);

    // 2. Public registration cannot elevate role to admin or employee
    const elev = await api(srv, '/api/auth/otp/request', {
      method: 'POST',
      body: {
        purpose: 'register',
        name: 'Rogue User',
        email: 'rogue@example.com',
        phone: '9820100001',
        role: 'admin',
      },
    });
    assert.equal(elev.status, 403);

    // 3. Internal roles are used only by this isolated authorization test.
    const emp1 = { token: tokenFor(srv, 'EMP-01') };
    const emp2 = { token: tokenFor(srv, 'EMP-02') };
    const admin = await api(srv, '/api/auth/admin-login', {
      method: 'POST',
      body: ADMIN_CREDENTIALS,
    });
    assert.equal(admin.status, 200);

    // 4. EMP-01 cannot access INQ-502 (assigned to EMP-02)
    const forbiddenDetail = await api(srv, '/api/inquiries/INQ-502', {
      token: emp1.token,
    });
    assert.equal(forbiddenDetail.status, 403);

    const emp1List = await api(srv, '/api/inquiries?pageSize=50', {
      token: emp1.token,
    });
    assert.equal(emp1List.status, 200);
    assert.equal(
      emp1List.data.items.some((i) => i.id === 'INQ-502'),
      false
    );

    // EMP-01 cannot filter by EMP-02
    const filterOther = await api(srv, '/api/inquiries?assignedEmployeeId=EMP-02', {
      token: emp1.token,
    });
    assert.equal(filterOther.status, 403);

    // 5. EMP-01 cannot assign, archive, delete, export CSV, or list employees
    assert.equal(
      (
        await api(srv, '/api/inquiries/INQ-501/assign', {
          method: 'PATCH',
          token: emp1.token,
          body: { employeeId: 'EMP-01' },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(srv, '/api/inquiries/INQ-501/archive', {
          method: 'PATCH',
          token: emp1.token,
          body: { archived: true },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(srv, '/api/inquiries/INQ-501', {
          method: 'DELETE',
          token: emp1.token,
        })
      ).status,
      403
    );
    assert.equal(
      (await api(srv, '/api/inquiries/export', { token: emp1.token })).status,
      403
    );
    assert.equal(
      (await api(srv, '/api/employees', { token: emp1.token })).status,
      403
    );

    // Employee stats do NOT expose team-wide employeeStats
    const empStats = await api(srv, '/api/inquiries/stats', { token: emp1.token });
    assert.equal(empStats.status, 200);
    assert.equal(empStats.data.employeeStats, undefined);

    // 6. Employee must claim unassigned lead INQ-501 before changing status
    const updateBeforeClaim = await api(srv, '/api/inquiries/INQ-501', {
      method: 'PATCH',
      token: emp1.token,
      body: { leadStatus: 'Contacted' },
    });
    assert.equal(updateBeforeClaim.status, 403);

    const claimRes = await api(srv, '/api/inquiries/INQ-501/claim', {
      method: 'PATCH',
      token: emp1.token,
      body: {},
    });
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.data.lead.assignedEmployeeId, 'EMP-01');

    // Second claim by EMP-02 fails with 403/409
    const doubleClaim = await api(srv, '/api/inquiries/INQ-501/claim', {
      method: 'PATCH',
      token: emp2.token,
      body: {},
    });
    assert.ok([403, 409].includes(doubleClaim.status));

    // EMP-01 updates status & adds internal comment with follow-up date
    const statusRes = await api(srv, '/api/inquiries/INQ-501', {
      method: 'PATCH',
      token: emp1.token,
      body: { leadStatus: 'Site Visit Scheduled' },
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.lead.leadStatus, 'Site Visit Scheduled');

    const commentRes = await api(srv, '/api/inquiries/INQ-501/comments', {
      method: 'POST',
      token: emp1.token,
      body: {
        commentKind: 'Call Summary',
        commentText: 'Scheduled Saturday 11 AM tour with buyer.',
        nextFollowupDate: '2026-12-20',
      },
    });
    assert.equal(commentRes.status, 201);

    // Verify audit trail recorded CLAIMED, STATUS_CHANGED, COMMENT_ADDED
    const fullDetail = await api(srv, '/api/inquiries/INQ-501', {
      token: emp1.token,
    });
    const actionTypes = fullDetail.data.activities.map((a) => a.actionType);
    assert.ok(actionTypes.includes('CLAIMED'));
    assert.ok(actionTypes.includes('STATUS_CHANGED'));
    assert.ok(actionTypes.includes('COMMENT_ADDED'));

    // 7. Admin reassigns, checks stats, archives, and exports CSV safely
    const assignRes = await api(srv, '/api/inquiries/INQ-501/assign', {
      method: 'PATCH',
      token: admin.data.token,
      body: { employeeId: 'EMP-02' },
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.data.lead.assignedEmployeeId, 'EMP-02');

    const adminStats = await api(srv, '/api/inquiries/stats', { token: admin.data.token });
    assert.equal(adminStats.status, 200);
    assert.ok(Array.isArray(adminStats.data.employeeStats));
    assert.ok(adminStats.data.employeeStats.length >= 3);

    // Formula-injection neutralization in CSV export
    await api(srv, '/api/inquiries', {
      method: 'POST',
      body: {
        propertyId: 'SN-BLR-102',
        buyerName: '=CMD("calc")',
        buyerPhone: '+44 7700 900111',
        inquiryType: 'Ask a Question',
        financingStatus: 'Self-Funded',
        notes: '+SUM(A1:A2)',
      },
    });

    const csvRes = await api(srv, '/api/inquiries/export', { token: admin.data.token });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
    assert.ok(csvRes.raw.includes(`"'=CMD(""calc"")"`));
    assert.ok(csvRes.raw.includes(`"'+SUM(A1:A2)"`));
  } finally {
    await srv.close();
  }
});

test('phone OTP is required for customer registration and sign-in; demo and customer-password auth are disabled', async () => {
  const requestedPhones = [];
  const srv = await startTestServer({
    otpProvider: {
      request: async (phone) => requestedPhones.push(phone),
      verify: async (_phone, otp) => otp === '246810',
    },
  });
  const identity = {
    name: 'Riya Kapoor',
    email: 'riya.kapoor@example.in',
    phone: '+91 98201 99887',
  };

  try {
    const request = await api(srv, '/api/auth/otp/request', {
      method: 'POST',
      body: { ...identity, purpose: 'register', role: 'buyer', city: 'Mumbai' },
    });
    assert.equal(request.status, 200);
    assert.deepEqual(requestedPhones, ['+91 98201 99887']);

    const invalidCode = await api(srv, '/api/auth/otp/verify', {
      method: 'POST',
      body: { ...identity, purpose: 'register', role: 'buyer', otp: '111111' },
    });
    assert.equal(invalidCode.status, 401);

    const registration = await api(srv, '/api/auth/otp/verify', {
      method: 'POST',
      body: { ...identity, purpose: 'register', role: 'buyer', city: 'Mumbai', otp: '246810' },
    });
    assert.equal(registration.status, 201);
    assert.equal(registration.data.user.email, identity.email);
    assert.equal(registration.data.user.phone, '+91 98201 99887');
    assert.equal(registration.data.user.role, 'buyer');

    const session = await api(srv, '/api/auth/me', { token: registration.data.token });
    assert.equal(session.status, 200);
    assert.equal(session.data.user.id, registration.data.user.id);

    const repeatRequest = await api(srv, '/api/auth/otp/request', {
      method: 'POST',
      body: { ...identity, purpose: 'register', role: 'buyer' },
    });
    assert.equal(repeatRequest.status, 200);
    const duplicate = await api(srv, '/api/auth/otp/verify', {
      method: 'POST',
      body: { ...identity, purpose: 'register', role: 'buyer', otp: '246810' },
    });
    assert.equal(duplicate.status, 409);

    const loginRequest = await api(srv, '/api/auth/otp/request', {
      method: 'POST',
      body: { ...identity, purpose: 'login' },
    });
    assert.equal(loginRequest.status, 200);
    const login = await api(srv, '/api/auth/otp/verify', {
      method: 'POST',
      body: { ...identity, purpose: 'login', otp: '246810' },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.id, registration.data.user.id);

    const mismatchedIdentity = await api(srv, '/api/auth/otp/verify', {
      method: 'POST',
      body: { ...identity, name: 'Someone Else', purpose: 'login', otp: '246810' },
    });
    assert.equal(mismatchedIdentity.status, 401);

    assert.equal((await api(srv, '/api/auth/login', { method: 'POST', body: ADMIN_CREDENTIALS })).status, 404);
    assert.equal((await api(srv, '/api/auth/register', { method: 'POST', body: identity })).status, 404);
    assert.equal(
      (await api(srv, '/api/auth/demo-session', { method: 'POST', body: { persona: 'admin' } })).status,
      404
    );
  } finally {
    await srv.close();
  }
});

test('administrator password is environment-provisioned and rejects non-admin credentials', async () => {
  const srv = await startTestServer();
  try {
    const successful = await api(srv, '/api/auth/admin-login', {
      method: 'POST',
      body: ADMIN_CREDENTIALS,
    });
    assert.equal(successful.status, 200);
    assert.equal(successful.data.user.role, 'admin');

    const customer = await api(srv, '/api/auth/admin-login', {
      method: 'POST',
      body: { email: 'buyer@example.invalid', password: ADMIN_CREDENTIALS.password },
    });
    assert.equal(customer.status, 401);

    const wrongPassword = await api(srv, '/api/auth/admin-login', {
      method: 'POST',
      body: {
        email: ADMIN_CREDENTIALS.email,
        password: 'not-the-configured-admin-password',
      },
    });
    assert.equal(wrongPassword.status, 401);
  } finally {
    await srv.close();
  }
});
