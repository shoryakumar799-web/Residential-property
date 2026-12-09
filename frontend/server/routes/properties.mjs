import crypto from 'node:crypto';
import { requireAuth, requireRoles } from '../auth.mjs';
import { HttpError, readJsonBody, sendJson } from '../httpUtils.mjs';
import { SEED_CITIES } from '../seed.mjs';
import { sanitizeText } from '../validation.mjs';

export function serializeProperty(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    city: row.city,
    locality: row.locality,
    address: row.address,
    category: row.category,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    areaSqFt: row.area_sqft,
    priceInr: row.price_inr,
    pricePerSqFt: row.price_per_sqft,
    furnishing: row.furnishing,
    verification: row.verification,
    ...(row.rera_id ? { reraId: row.rera_id } : {}),
    images: JSON.parse(row.images_json),
    description: row.description,
    highlights: JSON.parse(row.highlights_json),
    amenities: JSON.parse(row.amenities_json),
    facing: row.facing,
    floorInfo: row.floor_info,
    ageYears: row.age_years,
    parkingSpots: row.parking_spots,
    coordinates: { lat: row.lat, lng: row.lng },
    listedBy: JSON.parse(row.listed_by_json),
    isFeatured: Boolean(row.is_featured),
    createdAt: row.created_at,
    status: row.status,
    isFixture: false,
  };
}

export async function handlePropertyRoutes(req, res, pathname, searchParams, { db }) {
  if (req.method === 'GET' && pathname === '/api/cities') {
    const activeRows = db.prepare("SELECT city, price_inr FROM properties WHERE status = 'Active'").all();
    const cities = SEED_CITIES.map((c) => {
      const matching = activeRows.filter((r) => r.city === c.name);
      return {
        ...c,
        propertyCount: matching.length || c.propertyCount,
        startingPriceInr:
          matching.length > 0 ? Math.min(...matching.map((m) => m.price_inr)) : c.startingPriceInr,
      };
    });
    sendJson(res, 200, cities);
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/properties') {
    const includeNonActive = searchParams.get('includeNonActive') === 'true';
    let rows = db.prepare('SELECT * FROM properties').all().map(serializeProperty);

    if (!includeNonActive) {
      rows = rows.filter((p) => p.status === 'Active');
    }

    const city = searchParams.get('city');
    if (city) {
      const c = city.toLowerCase();
      rows = rows.filter((p) => p.city.toLowerCase().includes(c));
    }

    const locality = searchParams.get('locality');
    if (locality) {
      const loc = locality.toLowerCase();
      rows = rows.filter(
        (p) =>
          p.locality.toLowerCase().includes(loc) ||
          p.title.toLowerCase().includes(loc) ||
          p.address.toLowerCase().includes(loc)
      );
    }

    const category = searchParams.get('category');
    if (category) {
      rows = rows.filter((p) => p.category === category);
    }

    const minBudget = Number(searchParams.get('minBudget') || 0);
    if (minBudget > 0) rows = rows.filter((p) => p.priceInr >= minBudget);

    const maxBudget = Number(searchParams.get('maxBudget') || 0);
    if (maxBudget > 0) rows = rows.filter((p) => p.priceInr <= maxBudget);

    const bedroomsParam = searchParams.get('bedrooms');
    if (bedroomsParam !== null && bedroomsParam !== '') {
      const beds = Number(bedroomsParam);
      rows = beds >= 4 ? rows.filter((p) => p.bedrooms >= 4) : rows.filter((p) => p.bedrooms === beds);
    }

    const bathroomsParam = searchParams.get('bathrooms');
    if (bathroomsParam !== null && bathroomsParam !== '') {
      const baths = Number(bathroomsParam);
      rows = baths >= 4 ? rows.filter((p) => p.bathrooms >= 4) : rows.filter((p) => p.bathrooms >= baths);
    }

    const minArea = Number(searchParams.get('minArea') || 0);
    if (minArea > 0) rows = rows.filter((p) => p.areaSqFt >= minArea);

    const maxArea = Number(searchParams.get('maxArea') || 0);
    if (maxArea > 0) rows = rows.filter((p) => p.areaSqFt <= maxArea);

    const furnishing = searchParams.get('furnishing');
    if (furnishing) rows = rows.filter((p) => p.furnishing === furnishing);

    const amenitiesParam = searchParams.get('amenities');
    if (amenitiesParam) {
      const reqAmenities = amenitiesParam.split(',').filter(Boolean);
      if (reqAmenities.length > 0) {
        rows = rows.filter((p) => reqAmenities.every((a) => p.amenities.includes(a)));
      }
    }

    const sortBy = searchParams.get('sortBy') || 'featured';
    switch (sortBy) {
      case 'price-asc':
        rows.sort((a, b) => a.priceInr - b.priceInr);
        break;
      case 'price-desc':
        rows.sort((a, b) => b.priceInr - a.priceInr);
        break;
      case 'area-desc':
        rows.sort((a, b) => b.areaSqFt - a.areaSqFt);
        break;
      case 'newest':
        rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      default:
        rows.sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
        break;
    }

    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get('pageSize') || 6)));
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    sendJson(res, 200, {
      items: rows.slice(start, start + pageSize),
      total,
      page: safePage,
      pageSize,
      totalPages,
      sourceMode: 'api',
    });
    return true;
  }

  const similarMatch = pathname.match(/^\/api\/properties\/([^/]+)\/similar$/);
  if (req.method === 'GET' && similarMatch) {
    const idOrSlug = decodeURIComponent(similarMatch[1]);
    const target = db
      .prepare('SELECT id, city, category FROM properties WHERE id = ? OR slug = ?')
      .get(idOrSlug, idOrSlug);
    if (!target) {
      throw new HttpError(404, 'PROPERTY_NOT_FOUND', 'Property listing could not be found.');
    }
    const others = db
      .prepare("SELECT * FROM properties WHERE id != ? AND status = 'Active'")
      .all(target.id)
      .map(serializeProperty)
      .sort((a, b) => {
        const aScore = (a.city === target.city ? 2 : 0) + (a.category === target.category ? 1 : 0);
        const bScore = (b.city === target.city ? 2 : 0) + (b.category === target.category ? 1 : 0);
        return bScore - aScore;
      })
      .slice(0, 3);

    sendJson(res, 200, others);
    return true;
  }

  const propMatch = pathname.match(/^\/api\/properties\/([^/]+)$/);
  if (req.method === 'GET' && propMatch) {
    const idOrSlug = decodeURIComponent(propMatch[1]);
    const row = db
      .prepare('SELECT * FROM properties WHERE id = ? OR slug = ?')
      .get(idOrSlug, idOrSlug);
    if (!row) {
      throw new HttpError(404, 'PROPERTY_NOT_FOUND', 'Property listing could not be found.');
    }
    sendJson(res, 200, serializeProperty(row));
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/properties') {
    const user = requireAuth(req, db);
    requireRoles(user, ['seller', 'agent', 'admin']);
    const body = await readJsonBody(req);

    const title = sanitizeText(body.title, 140);
    const city = sanitizeText(body.city, 60);
    const locality = sanitizeText(body.locality, 100);
    const address = sanitizeText(body.address, 220);
    const priceInr = Math.round(Number(body.priceInr));
    const areaSqFt = Math.round(Number(body.areaSqFt));

    if (!title || !city || !locality || !(priceInr > 0) || !(areaSqFt > 0)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Missing required property listing fields.');
    }

    const id = `SN-NEW-${crypto.randomInt(200, 999)}`;
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.toLowerCase()}`;
    const pricePerSqFt = Math.round(priceInr / Math.max(1, areaSqFt));
    const nowIso = new Date().toISOString();
    const listedBy = {
      id: user.id,
      name: user.name,
      role: user.role === 'agent' ? 'Partner Agent' : 'Owner',
      ...(user.agencyName ? { agency: user.agencyName } : {}),
      verified: true,
      phone: user.phone,
      email: user.email,
      responseTime: 'Typically replies within 2 hours',
      listingsCount: 1,
    };

    db.prepare(`
      INSERT INTO properties (
        id, slug, title, city, locality, address, category, bedrooms, bathrooms, area_sqft,
        price_inr, price_per_sqft, furnishing, verification, rera_id, images_json, description,
        highlights_json, amenities_json, facing, floor_info, age_years, parking_spots, lat, lng,
        listed_by_json, owner_or_agent_id, is_featured, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      id,
      slug,
      title,
      city,
      locality,
      address || `${locality}, ${city}`,
      sanitizeText(body.category || 'Apartment', 40),
      Math.max(1, Number(body.bedrooms || 3)),
      Math.max(1, Number(body.bathrooms || 3)),
      areaSqFt,
      priceInr,
      pricePerSqFt,
      sanitizeText(body.furnishing || 'Semi-Furnished', 40),
      'Pending Review',
      body.reraId ? sanitizeText(body.reraId, 60) : null,
      JSON.stringify(Array.isArray(body.images) && body.images.length > 0 ? body.images : [
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=85',
      ]),
      sanitizeText(body.description || 'Curated residential listing.', 2000, true),
      JSON.stringify(Array.isArray(body.highlights) ? body.highlights : []),
      JSON.stringify(Array.isArray(body.amenities) ? body.amenities : []),
      sanitizeText(body.facing || 'East', 40),
      sanitizeText(body.floorInfo || 'Standard Floor', 80),
      Math.max(0, Number(body.ageYears || 1)),
      Math.max(0, Number(body.parkingSpots || 2)),
      Number(body.coordinates?.lat || 19.076),
      Number(body.coordinates?.lng || 72.8777),
      JSON.stringify(listedBy),
      user.id,
      'Active',
      nowIso
    );

    const created = db.prepare('SELECT * FROM properties WHERE id = ?').get(id);
    sendJson(res, 201, serializeProperty(created));
    return true;
  }

  if (req.method === 'PATCH' && propMatch) {
    const user = requireAuth(req, db);
    requireRoles(user, ['admin']);
    const id = decodeURIComponent(propMatch[1]);
    const existing = db.prepare('SELECT * FROM properties WHERE id = ?').get(id);
    if (!existing) {
      throw new HttpError(404, 'PROPERTY_NOT_FOUND', 'Property listing not found.');
    }

    const body = await readJsonBody(req);
    const verification = body.verification ? sanitizeText(body.verification, 40) : existing.verification;
    const status = body.status ? sanitizeText(body.status, 30) : existing.status;

    db.prepare('UPDATE properties SET verification = ?, status = ? WHERE id = ?').run(
      verification,
      status,
      id
    );
    const updated = db.prepare('SELECT * FROM properties WHERE id = ?').get(id);
    sendJson(res, 200, serializeProperty(updated));
    return true;
  }

  return false;
}
