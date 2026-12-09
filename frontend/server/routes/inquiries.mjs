import crypto from 'node:crypto';
import {
  authenticateRequest,
  generateConfirmationToken,
  requireAuth,
  requireRoles,
} from '../auth.mjs';
import { HttpError, getClientIp, readJsonBody, sendJson } from '../httpUtils.mjs';
import { createRateLimiter } from '../rateLimit.mjs';
import {
  LEAD_STATUSES,
  escapeCsvCell,
  sanitizeText,
  validateCommentPayload,
  validateInquiryPayload,
} from '../validation.mjs';

const inquirySubmitLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: Number(process.env.STAYNEST_INQUIRY_RATE_LIMIT || 20),
});

function buildLeadWhereClause(user, searchParams) {
  const conditions = [];
  const params = [];

  if (user.role === 'admin') {
    const includeArchived = searchParams.get('includeArchived') === 'true';
    if (!includeArchived) {
      conditions.push('i.archived_at IS NULL');
    }
    const assigned = searchParams.get('assignedEmployeeId');
    if (assigned === 'unassigned') {
      conditions.push('i.assigned_employee_id IS NULL');
    } else if (assigned && assigned !== 'all') {
      conditions.push('i.assigned_employee_id = ?');
      params.push(assigned);
    }
  } else if (user.role === 'employee') {
    conditions.push('i.archived_at IS NULL');
    const scope = searchParams.get('assignedEmployeeId') || 'all';
    if (scope === 'me' || scope === user.id) {
      conditions.push('i.assigned_employee_id = ?');
      params.push(user.id);
    } else if (scope === 'unassigned') {
      conditions.push('i.assigned_employee_id IS NULL');
    } else if (scope === 'all') {
      conditions.push('(i.assigned_employee_id = ? OR i.assigned_employee_id IS NULL)');
      params.push(user.id);
    } else {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Employees cannot filter or view leads assigned to other employees.'
      );
    }
  } else if (user.role === 'buyer') {
    conditions.push('i.archived_at IS NULL');
    conditions.push('i.submitted_by_user_id = ?');
    params.push(user.id);
  } else if (user.role === 'seller' || user.role === 'agent') {
    conditions.push('i.archived_at IS NULL');
    conditions.push('i.property_owner_id = ?');
    params.push(user.id);
  } else {
    throw new HttpError(403, 'FORBIDDEN', 'Role not authorized to list inquiries.');
  }

  const search = sanitizeText(searchParams.get('search') || '', 120);
  if (search) {
    const like = `%${search.toLowerCase()}%`;
    conditions.push(
      `(LOWER(i.buyer_name) LIKE ? OR LOWER(i.buyer_phone) LIKE ? OR LOWER(COALESCE(i.buyer_email, '')) LIKE ? OR LOWER(i.property_title_snapshot) LIKE ? OR LOWER(i.reference_code) LIKE ?)`
    );
    params.push(like, like, like, like, like);
  }

  const status = searchParams.get('status');
  if (status && status !== 'all') {
    conditions.push('i.lead_status = ?');
    params.push(status);
  }

  const inquiryType = searchParams.get('inquiryType');
  if (inquiryType && inquiryType !== 'all') {
    conditions.push('i.inquiry_type = ?');
    params.push(inquiryType);
  }

  const propertyId = searchParams.get('propertyId');
  if (propertyId && propertyId !== 'all') {
    conditions.push('i.property_id = ?');
    params.push(propertyId);
  }

  const dateFrom = searchParams.get('dateFrom');
  if (dateFrom) {
    const fromIso = new Date(`${dateFrom}T00:00:00.000Z`);
    if (!Number.isNaN(fromIso.getTime())) {
      conditions.push('i.created_at >= ?');
      params.push(fromIso.toISOString());
    }
  }

  const dateTo = searchParams.get('dateTo');
  if (dateTo) {
    const toIso = new Date(`${dateTo}T23:59:59.999Z`);
    if (!Number.isNaN(toIso.getTime())) {
      conditions.push('i.created_at <= ?');
      params.push(toIso.toISOString());
    }
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereSql, params };
}

function serializeLeadRow(row, viewerRole) {
  const images = row.property_images_json ? JSON.parse(row.property_images_json) : [];
  const base = {
    id: row.id,
    referenceId: row.reference_code,
    propertyId: row.property_id,
    propertyTitle: row.property_title_snapshot,
    listedPrice: row.listed_price_snapshot,
    propertyUrl: row.property_url_snapshot,
    propertyImage: images[0] || '',
    propertyLocation:
      row.property_locality && row.property_city
        ? `${row.property_locality}, ${row.property_city}`
        : '',
    inquiryType: row.inquiry_type,
    preferredDateTime: row.preferred_datetime,
    financingStatus: row.financing_status,
    notes: row.notes,
    leadStatus: row.lead_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (viewerRole === 'buyer') {
    return {
      ...base,
      buyerName: row.buyer_name,
      buyerPhone: row.buyer_phone,
      buyerEmail: row.buyer_email,
    };
  }

  if (viewerRole === 'seller' || viewerRole === 'agent') {
    return {
      ...base,
      buyerName: row.buyer_name,
      buyerPhone: row.buyer_phone,
      buyerEmail: row.buyer_email,
    };
  }

  return {
    ...base,
    buyerName: row.buyer_name,
    buyerPhone: row.buyer_phone,
    buyerEmail: row.buyer_email,
    propertyOwnerId: row.property_owner_id,
    assignedEmployeeId: row.assigned_employee_id,
    assignedEmployeeName: row.assigned_employee_name || null,
    assignedEmployeeEmail: row.assigned_employee_email || null,
    archivedAt: row.archived_at,
    commentCount: Number(row.comment_count || 0),
    nextFollowupDate: row.next_followup_date || null,
  };
}

function ensureStaffLeadAccess(db, user, inquiryId) {
  const row = db
    .prepare(
      `SELECT i.*,
              p.images_json AS property_images_json,
              p.locality AS property_locality,
              p.city AS property_city,
              u.name AS assigned_employee_name,
              u.email AS assigned_employee_email
       FROM inquiries i
       LEFT JOIN properties p ON p.id = i.property_id
       LEFT JOIN users u ON u.id = i.assigned_employee_id
       WHERE i.id = ?`
    )
    .get(inquiryId);

  if (!row) {
    throw new HttpError(404, 'INQUIRY_NOT_FOUND', 'Inquiry record not found.');
  }

  if (user.role === 'employee') {
    if (row.archived_at) {
      throw new HttpError(404, 'INQUIRY_NOT_FOUND', 'Inquiry record is archived or unavailable.');
    }
    if (row.assigned_employee_id && row.assigned_employee_id !== user.id) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'You do not have permission to access leads assigned to another employee.'
      );
    }
  }

  return row;
}

export async function handleInquiryRoutes(req, res, pathname, searchParams, { db, withTransaction }) {
  // 1. Public: Submit Buyer Inquiry
  if (req.method === 'POST' && pathname === '/api/inquiries') {
    const ip = getClientIp(req);
    const rate = inquirySubmitLimiter(ip);
    if (!rate.allowed) {
      throw new HttpError(
        429,
        'RATE_LIMITED',
        'Too many inquiry submissions from your connection. Please try again in a few minutes.'
      );
    }

    const body = await readJsonBody(req);
    const validation = validateInquiryPayload(body);
    if (!validation.valid) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        'Please correct the highlighted fields and try again.',
        validation.errors
      );
    }

    const input = validation.data;
    const property = db
      .prepare('SELECT id, slug, title, price_inr, owner_or_agent_id, status FROM properties WHERE id = ? OR slug = ?')
      .get(input.propertyId, input.propertyId);

    if (!property || property.status !== 'Active') {
      throw new HttpError(
        404,
        'PROPERTY_NOT_FOUND',
        'The selected property listing is unavailable or no longer active.'
      );
    }

    const fingerprint = `${property.id}|${input.phoneFingerprint}|${input.inquiryType}`;
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const recentDuplicate = db
      .prepare(
        `SELECT id, reference_code
         FROM inquiries
         WHERE dedupe_fingerprint = ? AND created_at >= ? AND archived_at IS NULL
         LIMIT 1`
      )
      .get(fingerprint, fiveMinutesAgo);

    if (recentDuplicate) {
      throw new HttpError(
        409,
        'DUPLICATE_INQUIRY',
        `You already submitted a ${input.inquiryType.toLowerCase()} request for this property (Ref: ${recentDuplicate.reference_code}). Our team will reach out shortly.`
      );
    }

    const maybeUser = authenticateRequest(req, db);
    const nowIso = new Date().toISOString();
    const id = `INQ-${crypto.randomInt(1000, 9999)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const referenceCode = `SNQ-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const confirmationToken = generateConfirmationToken();
    const propertyUrl = `/properties/${property.id}`;

    withTransaction(() => {
      db.prepare(`
        INSERT INTO inquiries (
          id, reference_code, confirmation_token, buyer_name, buyer_phone, buyer_email,
          property_id, property_title_snapshot, listed_price_snapshot, property_url_snapshot, property_owner_id,
          inquiry_type, preferred_datetime, financing_status, notes, lead_status,
          assigned_employee_id, submitted_by_user_id, dedupe_fingerprint, created_at, updated_at, archived_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', NULL, ?, ?, ?, ?, NULL)
      `).run(
        id,
        referenceCode,
        confirmationToken,
        input.buyerName,
        input.buyerPhone,
        input.buyerEmail,
        property.id,
        property.title,
        property.price_inr,
        propertyUrl,
        property.owner_or_agent_id || null,
        input.inquiryType,
        input.preferredDateTime,
        input.financingStatus,
        input.notes,
        maybeUser ? maybeUser.id : null,
        fingerprint,
        nowIso,
        nowIso
      );

      db.prepare(`
        INSERT INTO lead_activities (
          id, inquiry_id, actor_user_id, actor_name, actor_role, action_type, previous_value, new_value, created_at
        ) VALUES (?, ?, ?, ?, ?, 'CREATED', NULL, ?, ?)
      `).run(
        `ACT-${crypto.randomBytes(6).toString('hex')}`,
        id,
        maybeUser ? maybeUser.id : null,
        input.buyerName,
        maybeUser ? maybeUser.role : 'buyer',
        `Inquiry submitted (${input.inquiryType})`,
        nowIso
      );
    });

    // Public-safe confirmation payload ONLY
    sendJson(res, 201, {
      id,
      referenceId: referenceCode,
      confirmationToken,
      propertyId: property.id,
      propertyTitle: property.title,
      inquiryType: input.inquiryType,
      submittedAt: nowIso,
    });
    return true;
  }

  // 2. Public: Limited Inquiry Confirmation Lookup with Secure Token
  const confirmMatch = pathname.match(/^\/api\/inquiries\/([^/]+)\/confirmation$/);
  if (req.method === 'GET' && confirmMatch) {
    const idOrRef = decodeURIComponent(confirmMatch[1]);
    const token = searchParams.get('token') || '';
    const row = db
      .prepare(
        `SELECT id, reference_code, confirmation_token, property_id, property_title_snapshot, inquiry_type, created_at
         FROM inquiries
         WHERE id = ? OR reference_code = ?`
      )
      .get(idOrRef, idOrRef);

    if (!row) {
      throw new HttpError(404, 'INQUIRY_NOT_FOUND', 'Inquiry confirmation was not found.');
    }

    const tokenBuf = Buffer.from(token);
    const expectedBuf = Buffer.from(row.confirmation_token || '');
    if (
      !token ||
      tokenBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(tokenBuf, expectedBuf)
    ) {
      throw new HttpError(
        403,
        'INVALID_CONFIRMATION_TOKEN',
        'A valid confirmation reference token is required to view this receipt.'
      );
    }

    sendJson(res, 200, {
      id: row.id,
      referenceId: row.reference_code,
      propertyId: row.property_id,
      propertyTitle: row.property_title_snapshot,
      inquiryType: row.inquiry_type,
      submittedAt: row.created_at,
    });
    return true;
  }

  // 3. Protected: Role-Scoped KPI Statistics
  if (req.method === 'GET' && pathname === '/api/inquiries/stats') {
    const user = requireAuth(req, db);
    requireRoles(user, ['admin', 'employee']);

    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const todayIso = startOfToday.toISOString();

    let scopeSql = 'WHERE archived_at IS NULL';
    const scopeParams = [];

    if (user.role === 'employee') {
      scopeSql += ' AND (assigned_employee_id = ? OR assigned_employee_id IS NULL)';
      scopeParams.push(user.id);
    }

    const summary = db
      .prepare(
        `SELECT
          COUNT(*) AS totalInquiries,
          SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS newToday,
          SUM(CASE WHEN lead_status = 'Site Visit Scheduled' THEN 1 ELSE 0 END) AS siteVisitsScheduled,
          SUM(CASE WHEN lead_status = 'Closed' THEN 1 ELSE 0 END) AS closedConverted,
          SUM(CASE WHEN assigned_employee_id IS NULL THEN 1 ELSE 0 END) AS unassignedCount
         FROM inquiries
         ${scopeSql}`
      )
      .get(todayIso, ...scopeParams);

    const statusRows = db
      .prepare(
        `SELECT lead_status, COUNT(*) AS count
         FROM inquiries
         ${scopeSql}
         GROUP BY lead_status`
      )
      .all(...scopeParams);

    const byStatus = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0]));
    for (const r of statusRows) {
      byStatus[r.lead_status] = r.count;
    }

    const result = {
      totalInquiries: Number(summary.totalInquiries || 0),
      newToday: Number(summary.newToday || 0),
      siteVisitsScheduled: Number(summary.siteVisitsScheduled || 0),
      closedConverted: Number(summary.closedConverted || 0),
      unassignedCount: Number(summary.unassignedCount || 0),
      byStatus,
    };

    if (user.role === 'employee') {
      const mine = db
        .prepare(
          `SELECT COUNT(*) AS myAssignedCount
           FROM inquiries
           WHERE archived_at IS NULL AND assigned_employee_id = ?`
        )
        .get(user.id);
      result.myAssignedCount = Number(mine.myAssignedCount || 0);
    }

    if (user.role === 'admin') {
      const empRows = db
        .prepare(
          `SELECT u.id AS employeeId,
                  u.name AS name,
                  u.city AS city,
                  COUNT(i.id) AS totalAssigned,
                  SUM(CASE WHEN i.lead_status = 'New' THEN 1 ELSE 0 END) AS newCount,
                  SUM(CASE WHEN i.lead_status = 'Site Visit Scheduled' THEN 1 ELSE 0 END) AS siteVisitsScheduled,
                  SUM(CASE WHEN i.lead_status = 'Negotiating' THEN 1 ELSE 0 END) AS negotiating,
                  SUM(CASE WHEN i.lead_status = 'Closed' THEN 1 ELSE 0 END) AS closedConverted
           FROM users u
           LEFT JOIN inquiries i ON i.assigned_employee_id = u.id AND i.archived_at IS NULL
           WHERE u.role = 'employee' AND u.is_active = 1
           GROUP BY u.id
           ORDER BY totalAssigned DESC, u.name ASC`
        )
        .all();

      result.employeeStats = empRows.map((r) => {
        const total = Number(r.totalAssigned || 0);
        const closed = Number(r.closedConverted || 0);
        return {
          employeeId: r.employeeId,
          name: r.name,
          city: r.city,
          totalAssigned: total,
          newCount: Number(r.newCount || 0),
          siteVisitsScheduled: Number(r.siteVisitsScheduled || 0),
          negotiating: Number(r.negotiating || 0),
          closedConverted: closed,
          conversionRate: total > 0 ? Math.round((closed / total) * 100) : 0,
        };
      });
    }

    sendJson(res, 200, result);
    return true;
  }

  // 4. Protected: CSV Export (Admin Only)
  if (req.method === 'GET' && pathname === '/api/inquiries/export') {
    const user = requireAuth(req, db);
    requireRoles(user, ['admin']);

    const { whereSql, params } = buildLeadWhereClause(user, searchParams);
    const rows = db
      .prepare(
        `SELECT i.*, u.name AS assigned_employee_name
         FROM inquiries i
         LEFT JOIN users u ON u.id = i.assigned_employee_id
         ${whereSql}
         ORDER BY i.created_at DESC`
      )
      .all(...params);

    const headers = [
      'Reference ID',
      'Submission Date',
      'Buyer Name',
      'Phone Number',
      'Email Address',
      'Property ID',
      'Property Title',
      'Listed Price (INR)',
      'Inquiry Type',
      'Preferred Date/Time',
      'Financing Status',
      'Lead Status',
      'Assigned Employee',
      'Additional Notes',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.reference_code,
          r.created_at,
          r.buyer_name,
          r.buyer_phone,
          r.buyer_email || '',
          r.property_id,
          r.property_title_snapshot,
          r.listed_price_snapshot,
          r.inquiry_type,
          r.preferred_datetime || '',
          r.financing_status,
          r.lead_status,
          r.assigned_employee_name || 'Unassigned',
          r.notes || '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    const csv = lines.join('\r\n');
    const filename = `staynest-leads-${new Date().toISOString().split('T')[0]}.csv`;
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    res.end(csv);
    return true;
  }

  // 5. Protected: List Authorized Leads (Filtered + Sorted + Server-Side Paginated)
  if (req.method === 'GET' && pathname === '/api/inquiries') {
    const user = requireAuth(req, db);
    const { whereSql, params } = buildLeadWhereClause(user, searchParams);

    const sortByMap = {
      createdAt: 'i.created_at',
      updatedAt: 'i.updated_at',
      listedPrice: 'i.listed_price_snapshot',
      leadStatus: 'i.lead_status',
      buyerName: 'i.buyer_name',
    };
    const sortBy = sortByMap[searchParams.get('sortBy')] || 'i.created_at';
    const sortOrder = searchParams.get('sortOrder') === 'asc' ? 'ASC' : 'DESC';

    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get('pageSize') || 10)));
    const page = Math.max(1, Number(searchParams.get('page') || 1));

    const total = db
      .prepare(`SELECT COUNT(*) AS count FROM inquiries i ${whereSql}`)
      .get(...params).count;

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const rows = db
      .prepare(
        `SELECT i.*,
                p.images_json AS property_images_json,
                p.locality AS property_locality,
                p.city AS property_city,
                u.name AS assigned_employee_name,
                u.email AS assigned_employee_email,
                (SELECT COUNT(*) FROM lead_comments c WHERE c.inquiry_id = i.id) AS comment_count,
                (SELECT c2.next_followup_date FROM lead_comments c2
                 WHERE c2.inquiry_id = i.id AND c2.next_followup_date IS NOT NULL
                 ORDER BY c2.created_at DESC LIMIT 1) AS next_followup_date
         FROM inquiries i
         LEFT JOIN properties p ON p.id = i.property_id
         LEFT JOIN users u ON u.id = i.assigned_employee_id
         ${whereSql}
         ORDER BY ${sortBy} ${sortOrder}
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset);

    sendJson(res, 200, {
      items: rows.map((r) => serializeLeadRow(r, user.role)),
      total,
      page: safePage,
      pageSize,
      totalPages,
    });
    return true;
  }

  // 6. Protected: Internal Comments Subroutes
  const commentsMatch = pathname.match(/^\/api\/inquiries\/([^/]+)\/comments$/);
  if (commentsMatch) {
    const user = requireAuth(req, db);
    requireRoles(user, ['admin', 'employee']);
    const inquiryId = decodeURIComponent(commentsMatch[1]);
    ensureStaffLeadAccess(db, user, inquiryId);

    if (req.method === 'GET') {
      const comments = db
        .prepare(
          `SELECT c.id, c.inquiry_id, c.author_user_id, c.comment_text, c.comment_kind, c.next_followup_date, c.created_at,
                  u.name AS author_name, u.role AS author_role
           FROM lead_comments c
           JOIN users u ON u.id = c.author_user_id
           WHERE c.inquiry_id = ?
           ORDER BY c.created_at DESC`
        )
        .all(inquiryId);

      sendJson(res, 200, {
        comments: comments.map((c) => ({
          id: c.id,
          inquiryId: c.inquiry_id,
          authorUserId: c.author_user_id,
          authorName: c.author_name,
          authorRole: c.author_role,
          commentText: c.comment_text,
          commentKind: c.comment_kind,
          nextFollowupDate: c.next_followup_date,
          createdAt: c.created_at,
        })),
      });
      return true;
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const validation = validateCommentPayload(body);
      if (!validation.valid) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid comment input.', validation.errors);
      }

      const nowIso = new Date().toISOString();
      const commentId = `CMT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

      withTransaction(() => {
        db.prepare(`
          INSERT INTO lead_comments (id, inquiry_id, author_user_id, comment_text, comment_kind, next_followup_date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          commentId,
          inquiryId,
          user.id,
          validation.data.commentText,
          validation.data.commentKind,
          validation.data.nextFollowupDate,
          nowIso
        );

        db.prepare('UPDATE inquiries SET updated_at = ? WHERE id = ?').run(nowIso, inquiryId);

        db.prepare(`
          INSERT INTO lead_activities (
            id, inquiry_id, actor_user_id, actor_name, actor_role, action_type, previous_value, new_value, created_at
          ) VALUES (?, ?, ?, ?, ?, 'COMMENT_ADDED', NULL, ?, ?)
        `).run(
          `ACT-${crypto.randomBytes(6).toString('hex')}`,
          inquiryId,
          user.id,
          user.name,
          user.role,
          `${validation.data.commentKind}: ${validation.data.commentText.slice(0, 72)}`,
          nowIso
        );
      });

      sendJson(res, 201, {
        comment: {
          id: commentId,
          inquiryId,
          authorUserId: user.id,
          authorName: user.name,
          authorRole: user.role,
          commentText: validation.data.commentText,
          commentKind: validation.data.commentKind,
          nextFollowupDate: validation.data.nextFollowupDate,
          createdAt: nowIso,
        },
      });
      return true;
    }
  }

  // 7. Protected: Claim Unassigned Lead (Employee / Admin)
  const claimMatch = pathname.match(/^\/api\/inquiries\/([^/]+)\/claim$/);
  if (req.method === 'PATCH' && claimMatch) {
    const user = requireAuth(req, db);
    requireRoles(user, ['admin', 'employee']);
    const inquiryId = decodeURIComponent(claimMatch[1]);
    const existing = ensureStaffLeadAccess(db, user, inquiryId);

    if (existing.assigned_employee_id) {
      throw new HttpError(
        409,
        'ALREADY_ASSIGNED',
        'This lead is already assigned and cannot be claimed from the unassigned pool.'
      );
    }

    const nowIso = new Date().toISOString();
    withTransaction(() => {
      const info = db
        .prepare(
          `UPDATE inquiries
           SET assigned_employee_id = ?, updated_at = ?
           WHERE id = ? AND assigned_employee_id IS NULL AND archived_at IS NULL`
        )
        .run(user.id, nowIso, inquiryId);

      if (info.changes === 0) {
        throw new HttpError(409, 'CLAIM_CONFLICT', 'Lead was just claimed by another team member.');
      }

      db.prepare(`
        INSERT INTO lead_activities (
          id, inquiry_id, actor_user_id, actor_name, actor_role, action_type, previous_value, new_value, created_at
        ) VALUES (?, ?, ?, ?, ?, 'CLAIMED', 'Unassigned', ?, ?)
      `).run(
        `ACT-${crypto.randomBytes(6).toString('hex')}`,
        inquiryId,
        user.id,
        user.name,
        user.role,
        user.name,
        nowIso
      );
    });

    const updated = ensureStaffLeadAccess(db, user, inquiryId);
    sendJson(res, 200, { lead: serializeLeadRow(updated, user.role) });
    return true;
  }

  // 8. Protected: Assign / Reassign Lead (Admin Only)
  const assignMatch = pathname.match(/^\/api\/inquiries\/([^/]+)\/assign$/);
  if (req.method === 'PATCH' && assignMatch) {
    const user = requireAuth(req, db);
    requireRoles(user, ['admin']);
    const inquiryId = decodeURIComponent(assignMatch[1]);
    const existing = ensureStaffLeadAccess(db, user, inquiryId);
    const body = await readJsonBody(req);

    const employeeId = body.employeeId ? sanitizeText(body.employeeId, 80) : null;
    let assigneeName = 'Unassigned';

    if (employeeId) {
      const target = db
        .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'employee' AND is_active = 1")
        .get(employeeId);
      if (!target) {
        throw new HttpError(400, 'INVALID_EMPLOYEE', 'Selected employee account is invalid or inactive.');
      }
      assigneeName = target.name;
    }

    const prevName = existing.assigned_employee_name || 'Unassigned';
    const nowIso = new Date().toISOString();

    withTransaction(() => {
      db.prepare('UPDATE inquiries SET assigned_employee_id = ?, updated_at = ? WHERE id = ?').run(
        employeeId,
        nowIso,
        inquiryId
      );

      db.prepare(`
        INSERT INTO lead_activities (
          id, inquiry_id, actor_user_id, actor_name, actor_role, action_type, previous_value, new_value, created_at
        ) VALUES (?, ?, ?, ?, ?, 'ASSIGNED', ?, ?, ?)
      `).run(
        `ACT-${crypto.randomBytes(6).toString('hex')}`,
        inquiryId,
        user.id,
        user.name,
        user.role,
        prevName,
        assigneeName,
        nowIso
      );
    });

    const updated = ensureStaffLeadAccess(db, user, inquiryId);
    sendJson(res, 200, { lead: serializeLeadRow(updated, user.role) });
    return true;
  }

  // 9. Protected: Archive / Restore Lead (Admin Only)
  const archiveMatch = pathname.match(/^\/api\/inquiries\/([^/]+)\/archive$/);
  if (req.method === 'PATCH' && archiveMatch) {
    const user = requireAuth(req, db);
    requireRoles(user, ['admin']);
    const inquiryId = decodeURIComponent(archiveMatch[1]);
    const existing = ensureStaffLeadAccess(db, user, inquiryId);
    const body = await readJsonBody(req);
    const shouldArchive = body.archived !== false;
    const nowIso = new Date().toISOString();

    withTransaction(() => {
      db.prepare('UPDATE inquiries SET archived_at = ?, updated_at = ? WHERE id = ?').run(
        shouldArchive ? nowIso : null,
        nowIso,
        inquiryId
      );

      db.prepare(`
        INSERT INTO lead_activities (
          id, inquiry_id, actor_user_id, actor_name, actor_role, action_type, previous_value, new_value, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `ACT-${crypto.randomBytes(6).toString('hex')}`,
        inquiryId,
        user.id,
        user.name,
        user.role,
        shouldArchive ? 'ARCHIVED' : 'RESTORED',
        existing.archived_at ? 'Archived' : 'Active',
        shouldArchive ? 'Archived' : 'Active',
        nowIso
      );
    });

    const updated = ensureStaffLeadAccess(db, user, inquiryId);
    sendJson(res, 200, { lead: serializeLeadRow(updated, user.role) });
    return true;
  }

  // 10. Protected: Get Single Lead Details / Update Status / Delete Spam
  const singleMatch = pathname.match(/^\/api\/inquiries\/([^/]+)$/);
  if (singleMatch) {
    const inquiryId = decodeURIComponent(singleMatch[1]);

    if (req.method === 'GET') {
      const user = requireAuth(req, db);
      requireRoles(user, ['admin', 'employee']);
      const row = ensureStaffLeadAccess(db, user, inquiryId);

      const comments = db
        .prepare(
          `SELECT c.id, c.inquiry_id, c.author_user_id, c.comment_text, c.comment_kind, c.next_followup_date, c.created_at,
                  u.name AS author_name, u.role AS author_role
           FROM lead_comments c
           JOIN users u ON u.id = c.author_user_id
           WHERE c.inquiry_id = ?
           ORDER BY c.created_at DESC`
        )
        .all(inquiryId);

      const activities = db
        .prepare(
          `SELECT id, inquiry_id, actor_user_id, actor_name, actor_role, action_type, previous_value, new_value, created_at
           FROM lead_activities
           WHERE inquiry_id = ?
           ORDER BY created_at DESC`
        )
        .all(inquiryId);

      sendJson(res, 200, {
        lead: serializeLeadRow(row, user.role),
        comments: comments.map((c) => ({
          id: c.id,
          inquiryId: c.inquiry_id,
          authorUserId: c.author_user_id,
          authorName: c.author_name,
          authorRole: c.author_role,
          commentText: c.comment_text,
          commentKind: c.comment_kind,
          nextFollowupDate: c.next_followup_date,
          createdAt: c.created_at,
        })),
        activities: activities.map((a) => ({
          id: a.id,
          inquiryId: a.inquiry_id,
          actorUserId: a.actor_user_id,
          actorName: a.actor_name,
          actorRole: a.actor_role,
          actionType: a.action_type,
          previousValue: a.previous_value,
          newValue: a.new_value,
          createdAt: a.created_at,
        })),
      });
      return true;
    }

    if (req.method === 'PATCH') {
      const user = requireAuth(req, db);
      requireRoles(user, ['admin', 'employee']);
      const existing = ensureStaffLeadAccess(db, user, inquiryId);
      const body = await readJsonBody(req);

      if (body.assignedEmployeeId !== undefined || body.role !== undefined || body.listedPrice !== undefined) {
        throw new HttpError(
          403,
          'FORBIDDEN_FIELD_UPDATE',
          'Protected fields (role, price, or assignment) cannot be modified through this endpoint.'
        );
      }

      if (user.role === 'employee' && existing.assigned_employee_id !== user.id) {
        throw new HttpError(
          403,
          'CLAIM_REQUIRED',
          'Please claim this unassigned lead before updating its status.'
        );
      }

      const nextStatus = sanitizeText(body.leadStatus || body.status || '', 40);
      if (!LEAD_STATUSES.includes(nextStatus)) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          `Lead status must be one of: ${LEAD_STATUSES.join(', ')}.`
        );
      }

      const nowIso = new Date().toISOString();
      if (nextStatus !== existing.lead_status) {
        withTransaction(() => {
          db.prepare('UPDATE inquiries SET lead_status = ?, updated_at = ? WHERE id = ?').run(
            nextStatus,
            nowIso,
            inquiryId
          );

          db.prepare(`
            INSERT INTO lead_activities (
              id, inquiry_id, actor_user_id, actor_name, actor_role, action_type, previous_value, new_value, created_at
            ) VALUES (?, ?, ?, ?, ?, 'STATUS_CHANGED', ?, ?, ?)
          `).run(
            `ACT-${crypto.randomBytes(6).toString('hex')}`,
            inquiryId,
            user.id,
            user.name,
            user.role,
            existing.lead_status,
            nextStatus,
            nowIso
          );
        });
      }

      const updated = ensureStaffLeadAccess(db, user, inquiryId);
      sendJson(res, 200, { lead: serializeLeadRow(updated, user.role) });
      return true;
    }

    if (req.method === 'DELETE') {
      const user = requireAuth(req, db);
      requireRoles(user, ['admin']);
      const existing = db.prepare('SELECT id FROM inquiries WHERE id = ?').get(inquiryId);
      if (!existing) {
        throw new HttpError(404, 'INQUIRY_NOT_FOUND', 'Inquiry record not found.');
      }

      withTransaction(() => {
        db.prepare('DELETE FROM inquiries WHERE id = ?').run(inquiryId);
      });

      sendJson(res, 200, { deleted: true, id: inquiryId });
      return true;
    }
  }

  return false;
}
