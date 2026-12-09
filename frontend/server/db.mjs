import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  SEED_PROPERTIES,
  SEED_USERS,
  SEED_VISITS,
  buildSeedActivities,
  buildSeedComments,
  buildSeedInquiries,
  hashPassword,
} from './seed.mjs';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'server', 'data', 'staynest.db');

export function createDatabase(
  dbPath = process.env.STAYNEST_DB_PATH || DEFAULT_DB_PATH,
  adminCredentials = {
    email: process.env.STAYNEST_ADMIN_EMAIL,
    password: process.env.STAYNEST_ADMIN_PASSWORD,
  }
) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('buyer', 'seller', 'agent', 'employee', 'admin')),
      city TEXT NOT NULL DEFAULT 'Mumbai',
      agency_name TEXT,
      rera_license TEXT,
      verified INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      city TEXT NOT NULL,
      locality TEXT NOT NULL,
      address TEXT NOT NULL,
      category TEXT NOT NULL,
      bedrooms INTEGER NOT NULL,
      bathrooms INTEGER NOT NULL,
      area_sqft INTEGER NOT NULL,
      price_inr INTEGER NOT NULL,
      price_per_sqft INTEGER NOT NULL,
      furnishing TEXT NOT NULL,
      verification TEXT NOT NULL,
      rera_id TEXT,
      images_json TEXT NOT NULL,
      description TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      amenities_json TEXT NOT NULL,
      facing TEXT NOT NULL,
      floor_info TEXT NOT NULL,
      age_years INTEGER NOT NULL,
      parking_spots INTEGER NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      listed_by_json TEXT NOT NULL,
      owner_or_agent_id TEXT,
      is_featured INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inquiries (
      id TEXT PRIMARY KEY,
      reference_code TEXT NOT NULL UNIQUE,
      confirmation_token TEXT NOT NULL,
      buyer_name TEXT NOT NULL CHECK(length(buyer_name) BETWEEN 2 AND 100),
      buyer_phone TEXT NOT NULL,
      buyer_email TEXT,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
      property_title_snapshot TEXT NOT NULL,
      listed_price_snapshot INTEGER NOT NULL CHECK(listed_price_snapshot > 0),
      property_url_snapshot TEXT NOT NULL,
      property_owner_id TEXT,
      inquiry_type TEXT NOT NULL CHECK(inquiry_type IN (
        'Schedule a Site Visit',
        'Request Price Breakdown',
        'Ask a Question',
        'Ready to Make an Offer'
      )),
      preferred_datetime TEXT,
      financing_status TEXT NOT NULL CHECK(financing_status IN ('Self-Funded', 'Home Loan Required')),
      notes TEXT,
      lead_status TEXT NOT NULL DEFAULT 'New' CHECK(lead_status IN (
        'New',
        'Contacted',
        'Site Visit Scheduled',
        'Negotiating',
        'Closed',
        'Not Interested'
      )),
      assigned_employee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      submitted_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      dedupe_fingerprint TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      archived_at TEXT
    );

    CREATE TABLE IF NOT EXISTS lead_comments (
      id TEXT PRIMARY KEY,
      inquiry_id TEXT NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
      author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      comment_text TEXT NOT NULL CHECK(length(comment_text) BETWEEN 2 AND 1500),
      comment_kind TEXT NOT NULL DEFAULT 'Note' CHECK(comment_kind IN ('Note', 'Call Summary', 'Follow-up')),
      next_followup_date TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lead_activities (
      id TEXT PRIMARY KEY,
      inquiry_id TEXT NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action_type TEXT NOT NULL,
      previous_value TEXT,
      new_value TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visits (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      property_title TEXT NOT NULL,
      city TEXT NOT NULL,
      locality TEXT NOT NULL,
      visitor_name TEXT NOT NULL,
      visitor_phone TEXT NOT NULL,
      preferred_date TEXT NOT NULL,
      preferred_slot TEXT NOT NULL,
      visit_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role, is_active);
    CREATE INDEX IF NOT EXISTS idx_active_customer_phone
      ON users(phone) WHERE role IN ('buyer', 'seller') AND is_active = 1;
    CREATE INDEX IF NOT EXISTS idx_properties_city_status ON properties(city, status);
    CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries(lead_status);
    CREATE INDEX IF NOT EXISTS idx_inquiries_assigned ON inquiries(assigned_employee_id);
    CREATE INDEX IF NOT EXISTS idx_inquiries_property ON inquiries(property_id);
    CREATE INDEX IF NOT EXISTS idx_inquiries_type ON inquiries(inquiry_type);
    CREATE INDEX IF NOT EXISTS idx_inquiries_created ON inquiries(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_inquiries_archived ON inquiries(archived_at);
    CREATE INDEX IF NOT EXISTS idx_inquiries_fingerprint ON inquiries(dedupe_fingerprint, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comments_inquiry ON lead_comments(inquiry_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activities_inquiry ON lead_activities(inquiry_id, created_at DESC);
  `);

  function withTransaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  seedIfEmpty(db, withTransaction);
  migrateLegacyDemoAccounts(db);
  configureAdminAccount(db, adminCredentials);

  return { db, withTransaction };
}

function migrateLegacyDemoAccounts(db) {
  const legacyUsers = db
    .prepare("SELECT id FROM users WHERE lower(email) LIKE '%@staynest-demo.in'")
    .all();
  for (const user of legacyUsers) {
    const disabledEmail = `disabled-${user.id.toLowerCase()}@example.invalid`;
    const disabledPhone = `disabled:${user.id}`;
    db.prepare(`
      UPDATE users
      SET email = ?, phone = ?, password_hash = ?, is_active = 0, verified = 0
      WHERE id = ?
    `).run(
      disabledEmail,
      disabledPhone,
      hashPassword(crypto.randomBytes(48).toString('hex')),
      user.id
    );
  }

  db.prepare(`
    UPDATE inquiries
    SET buyer_email = replace(lower(buyer_email), '@staynest-demo.in', '@example.invalid')
    WHERE lower(buyer_email) LIKE '%@staynest-demo.in'
  `).run();
  db.prepare(`
    UPDATE properties
    SET listed_by_json = replace(listed_by_json, '@staynest-demo.in', '@example.invalid')
    WHERE lower(listed_by_json) LIKE '%@staynest-demo.in%'
  `).run();

  const seededCustomers = db
    .prepare(`
      SELECT id FROM users
      WHERE role IN ('buyer', 'seller', 'agent') AND lower(email) LIKE '%@example.invalid'
    `)
    .all();
  for (const user of seededCustomers) {
    db.prepare(`
      UPDATE users
      SET phone = ?, password_hash = ?, is_active = 0, verified = 0
      WHERE id = ?
    `).run(
      `disabled:${user.id}`,
      hashPassword(crypto.randomBytes(48).toString('hex')),
      user.id
    );
  }
}

function configureAdminAccount(db, credentials) {
  const email = typeof credentials?.email === 'string' ? credentials.email.trim().toLowerCase() : '';
  const password = typeof credentials?.password === 'string' ? credentials.password : '';

  for (const admin of db.prepare("SELECT id FROM users WHERE role = 'admin'").all()) {
    db.prepare(`
      UPDATE users SET password_hash = ?, is_active = 0, verified = 0 WHERE id = ?
    `).run(hashPassword(crypto.randomBytes(48).toString('hex')), admin.id);
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || password.length < 16) {
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  const nowIso = new Date().toISOString();
  const id = existing?.id || `ADM-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const passwordHash = hashPassword(password);
  if (existing) {
    db.prepare(`
      UPDATE users
      SET name = 'StayNest Administrator', phone = '', password_hash = ?, role = 'admin',
          city = 'Mumbai', agency_name = NULL, rera_license = NULL, verified = 1,
          is_active = 1, created_at = ?
      WHERE id = ?
    `).run(passwordHash, nowIso, id);
    return;
  }

  db.prepare(`
    INSERT INTO users (
      id, name, email, phone, password_hash, role, city, agency_name, rera_license,
      verified, is_active, created_at
    ) VALUES (?, 'StayNest Administrator', ?, '', ?, 'admin', 'Mumbai', NULL, NULL, 1, 1, ?)
  `).run(id, email, passwordHash, nowIso);
}

function seedIfEmpty(db, withTransaction) {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  const propCount = db.prepare('SELECT COUNT(*) AS count FROM properties').get().count;
  if (userCount > 0 && propCount > 0) return;

  const nowIso = new Date().toISOString();
  withTransaction(() => {
    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (
        id, name, email, phone, password_hash, role, city, agency_name, rera_license, verified, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    for (const u of SEED_USERS) {
      insertUser.run(
        u.id,
        u.name,
        u.email.toLowerCase(),
        u.phone,
        hashPassword(crypto.randomBytes(48).toString('hex')),
        u.role,
        u.city,
        u.agency_name,
        u.rera_license,
        u.verified,
        nowIso
      );
    }

    const insertProp = db.prepare(`
      INSERT OR IGNORE INTO properties (
        id, slug, title, city, locality, address, category, bedrooms, bathrooms, area_sqft,
        price_inr, price_per_sqft, furnishing, verification, rera_id, images_json, description,
        highlights_json, amenities_json, facing, floor_info, age_years, parking_spots, lat, lng,
        listed_by_json, owner_or_agent_id, is_featured, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of SEED_PROPERTIES) {
      insertProp.run(
        p.id,
        p.slug,
        p.title,
        p.city,
        p.locality,
        p.address,
        p.category,
        p.bedrooms,
        p.bathrooms,
        p.areaSqFt,
        p.priceInr,
        p.pricePerSqFt,
        p.furnishing,
        p.verification,
        p.reraId,
        JSON.stringify(p.images),
        p.description,
        JSON.stringify(p.highlights),
        JSON.stringify(p.amenities),
        p.facing,
        p.floorInfo,
        p.ageYears,
        p.parkingSpots,
        p.coordinates.lat,
        p.coordinates.lng,
        JSON.stringify(p.listedBy),
        p.listedBy?.id || null,
        p.isFeatured ? 1 : 0,
        p.status,
        p.createdAt
      );
    }

    const inqCount = db.prepare('SELECT COUNT(*) AS count FROM inquiries').get().count;
    if (inqCount === 0) {
      const inquiries = buildSeedInquiries();
      const comments = buildSeedComments();
      const activities = buildSeedActivities(inquiries, comments);

      const insertInq = db.prepare(`
        INSERT INTO inquiries (
          id, reference_code, confirmation_token, buyer_name, buyer_phone, buyer_email,
          property_id, property_title_snapshot, listed_price_snapshot, property_url_snapshot, property_owner_id,
          inquiry_type, preferred_datetime, financing_status, notes, lead_status,
          assigned_employee_id, submitted_by_user_id, dedupe_fingerprint, created_at, updated_at, archived_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `);
      for (const inq of inquiries) {
        insertInq.run(
          inq.id,
          inq.reference_code,
          inq.confirmation_token,
          inq.buyer_name,
          inq.buyer_phone,
          inq.buyer_email,
          inq.property_id,
          inq.property_title_snapshot,
          inq.listed_price_snapshot,
          inq.property_url_snapshot,
          inq.property_owner_id,
          inq.inquiry_type,
          inq.preferred_datetime,
          inq.financing_status,
          inq.notes,
          inq.lead_status,
          inq.assigned_employee_id,
          inq.submitted_by_user_id,
          null,
          inq.created_at,
          inq.updated_at
        );
      }

      const insertComment = db.prepare(`
        INSERT INTO lead_comments (id, inquiry_id, author_user_id, comment_text, comment_kind, next_followup_date, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const c of comments) {
        insertComment.run(
          c.id,
          c.inquiry_id,
          c.author_user_id,
          c.comment_text,
          c.comment_kind,
          c.next_followup_date,
          c.created_at
        );
      }

      const insertAct = db.prepare(`
        INSERT INTO lead_activities (
          id, inquiry_id, actor_user_id, actor_name, actor_role, action_type, previous_value, new_value, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const a of activities) {
        insertAct.run(
          a.id,
          a.inquiry_id,
          a.actor_user_id,
          a.actor_name,
          a.actor_role,
          a.action_type,
          a.previous_value,
          a.new_value,
          a.created_at
        );
      }
    }

    const visitCount = db.prepare('SELECT COUNT(*) AS count FROM visits').get().count;
    if (visitCount === 0) {
      const insertVisit = db.prepare(`
        INSERT INTO visits (
          id, property_id, property_title, city, locality, visitor_name, visitor_phone,
          preferred_date, preferred_slot, visit_type, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const v of SEED_VISITS) {
        insertVisit.run(
          v.id,
          v.property_id,
          v.property_title,
          v.city,
          v.locality,
          v.visitor_name,
          v.visitor_phone,
          v.preferred_date,
          v.preferred_slot,
          v.visit_type,
          v.status,
          v.created_at
        );
      }
    }
  });
}
