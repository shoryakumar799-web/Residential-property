import crypto from 'node:crypto';
import { requireAuth } from '../auth.mjs';
import { HttpError, readJsonBody, sendJson } from '../httpUtils.mjs';
import { normalizeAndValidatePhone, sanitizeText } from '../validation.mjs';

function serializeVisit(row) {
  return {
    id: row.id,
    propertyId: row.property_id,
    propertyTitle: row.property_title,
    city: row.city,
    locality: row.locality,
    visitorName: row.visitor_name,
    visitorPhone: row.visitor_phone,
    preferredDate: row.preferred_date,
    preferredSlot: row.preferred_slot,
    visitType: row.visit_type,
    status: row.status,
  };
}

export async function handleVisitRoutes(req, res, pathname, { db }) {
  if (req.method === 'GET' && pathname === '/api/visits') {
    const user = requireAuth(req, db);
    const rows = db.prepare('SELECT * FROM visits ORDER BY created_at DESC').all();
    // Scope for buyers/sellers/agents or return staff view
    const filtered =
      user.role === 'admin' || user.role === 'employee'
        ? rows
        : rows.filter((r) => r.visitor_name === user.name || user.role === 'seller' || user.role === 'agent');
    sendJson(res, 200, filtered.map(serializeVisit));
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/visits') {
    const body = await readJsonBody(req);
    const propertyId = sanitizeText(body.propertyId, 80);
    const property = db.prepare('SELECT id, title, city, locality FROM properties WHERE id = ?').get(propertyId);
    if (!property) {
      throw new HttpError(404, 'PROPERTY_NOT_FOUND', 'Property listing not found.');
    }

    const visitorName = sanitizeText(body.visitorName, 100);
    const phoneCheck = normalizeAndValidatePhone(body.visitorPhone);
    const preferredDate = sanitizeText(body.preferredDate, 20);
    if (visitorName.length < 2 || !phoneCheck.valid || !preferredDate) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Please provide valid visitor name, phone, and preferred date.');
    }

    const today = new Date().toISOString().split('T')[0];
    if (preferredDate < today) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Visit date cannot be in the past.');
    }

    const id = `VST-${crypto.randomInt(400, 9999)}`;
    const nowIso = new Date().toISOString();
    const preferredSlot = sanitizeText(body.preferredSlot || 'Morning (10 AM - 12 PM)', 60);
    const visitType = sanitizeText(body.visitType || 'In-Person Tour', 40);

    db.prepare(`
      INSERT INTO visits (
        id, property_id, property_title, city, locality, visitor_name, visitor_phone,
        preferred_date, preferred_slot, visit_type, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)
    `).run(
      id,
      property.id,
      property.title,
      property.city,
      property.locality,
      visitorName,
      phoneCheck.normalized,
      preferredDate,
      preferredSlot,
      visitType,
      nowIso
    );

    const created = db.prepare('SELECT * FROM visits WHERE id = ?').get(id);
    sendJson(res, 201, serializeVisit(created));
    return true;
  }

  const visitMatch = pathname.match(/^\/api\/visits\/([^/]+)$/);
  if (req.method === 'PATCH' && visitMatch) {
    requireAuth(req, db);
    const id = decodeURIComponent(visitMatch[1]);
    const body = await readJsonBody(req);
    const status = sanitizeText(body.status, 30);
    if (!['Confirmed', 'Pending', 'Completed', 'Cancelled'].includes(status)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid visit status.');
    }
    const existing = db.prepare('SELECT id FROM visits WHERE id = ?').get(id);
    if (!existing) {
      throw new HttpError(404, 'VISIT_NOT_FOUND', 'Visit request not found.');
    }
    db.prepare('UPDATE visits SET status = ? WHERE id = ?').run(status, id);
    const updated = db.prepare('SELECT * FROM visits WHERE id = ?').get(id);
    sendJson(res, 200, serializeVisit(updated));
    return true;
  }

  return false;
}
