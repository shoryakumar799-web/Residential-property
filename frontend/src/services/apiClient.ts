import {
  FIXTURE_CITIES,
  FIXTURE_INITIAL_INQUIRIES,
  FIXTURE_INITIAL_VISITS,
  FIXTURE_PROPERTIES,
} from '../data/fixtures';
import {
  AuthUser,
  CitySummary,
  CommentKind,
  EmployeeSummary,
  FinancingStatus,
  Inquiry,
  InquiryConfirmation,
  InquiryType,
  LeadActivity,
  LeadComment,
  LeadFilters,
  LeadInquiry,
  LeadStats,
  LeadStatus,
  ListingStatus,
  PaginatedLeads,
  PaginatedProperties,
  Property,
  SearchFilters,
  VerificationStatus,
  VisitRequest,
} from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';

export const IS_FIXTURE_MODE = !API_BASE_URL;

const STORAGE_KEYS = {
  PROPERTIES: 'staynest_fixture_custom_properties',
  OVERRIDES: 'staynest_fixture_property_overrides',
  INQUIRIES: 'staynest_fixture_inquiries',
  VISITS: 'staynest_fixture_visits',
  AUTH_TOKEN: 'staynest_auth_token',
};

export class ApiError extends Error {
  status: number;
  code: string;
  fieldErrors?: Record<string, string>;

  constructor(status: number, code: string, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function getAuthToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
  } catch {
    return null;
  }
}

function buildAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getAuthToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseApiResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    let body: { error?: { code?: string; message?: string; fieldErrors?: Record<string, string> } } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(
      res.status,
      body.error?.code || `HTTP_${res.status}`,
      body.error?.message || `${fallbackMessage} (${res.status})`,
      body.error?.fieldErrors
    );
  }
  return (await res.json()) as T;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function getAllFixtureProperties(): Property[] {
  const custom = readJson<Property[]>(STORAGE_KEYS.PROPERTIES, []);
  const overrides = readJson<Record<string, Partial<Property>>>(STORAGE_KEYS.OVERRIDES, {});
  return [...custom, ...FIXTURE_PROPERTIES].map((item) =>
    overrides[item.id] ? { ...item, ...overrides[item.id] } : item
  );
}

export async function fetchProperties(
  filters: SearchFilters = {},
  options?: { includeNonActive?: boolean; simulateError?: boolean }
): Promise<PaginatedProperties> {
  if (API_BASE_URL) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val !== undefined && val !== '' && !(Array.isArray(val) && val.length === 0)) {
        params.set(key, Array.isArray(val) ? val.join(',') : String(val));
      }
    });
    if (options?.includeNonActive) {
      params.set('includeNonActive', 'true');
    }
    const res = await fetch(`${API_BASE_URL}/properties?${params.toString()}`);
    const data = await parseApiResponse<PaginatedProperties>(res, 'Unable to load properties');
    return { ...data, sourceMode: 'api' };
  }

  await sleep(260);
  if (options?.simulateError) {
    throw new Error('Simulated network interruption while loading residential listings.');
  }

  let list = getAllFixtureProperties();
  if (!options?.includeNonActive) {
    list = list.filter((p) => p.status === 'Active');
  }

  if (filters.city) {
    const c = filters.city.toLowerCase();
    list = list.filter((p) => p.city.toLowerCase().includes(c));
  }

  if (filters.locality) {
    const loc = filters.locality.toLowerCase();
    list = list.filter(
      (p) =>
        p.locality.toLowerCase().includes(loc) ||
        p.title.toLowerCase().includes(loc) ||
        p.address.toLowerCase().includes(loc)
    );
  }

  if (filters.category) {
    list = list.filter((p) => p.category === filters.category);
  }

  if (filters.minBudget !== undefined && filters.minBudget > 0) {
    list = list.filter((p) => p.priceInr >= filters.minBudget!);
  }

  if (filters.maxBudget !== undefined && filters.maxBudget > 0) {
    list = list.filter((p) => p.priceInr <= filters.maxBudget!);
  }

  if (filters.bedrooms !== undefined && filters.bedrooms !== '') {
    const beds = Number(filters.bedrooms);
    list = beds >= 4 ? list.filter((p) => p.bedrooms >= 4) : list.filter((p) => p.bedrooms === beds);
  }

  if (filters.bathrooms !== undefined && filters.bathrooms !== '') {
    const baths = Number(filters.bathrooms);
    list = baths >= 4 ? list.filter((p) => p.bathrooms >= 4) : list.filter((p) => p.bathrooms >= baths);
  }

  if (filters.minArea !== undefined && filters.minArea > 0) {
    list = list.filter((p) => p.areaSqFt >= filters.minArea!);
  }

  if (filters.maxArea !== undefined && filters.maxArea > 0) {
    list = list.filter((p) => p.areaSqFt <= filters.maxArea!);
  }

  if (filters.furnishing) {
    list = list.filter((p) => p.furnishing === filters.furnishing);
  }

  if (filters.amenities && filters.amenities.length > 0) {
    list = list.filter((p) =>
      filters.amenities!.every((amenity) => p.amenities.includes(amenity))
    );
  }

  switch (filters.sortBy) {
    case 'price-asc':
      list.sort((a, b) => a.priceInr - b.priceInr);
      break;
    case 'price-desc':
      list.sort((a, b) => b.priceInr - a.priceInr);
      break;
    case 'area-desc':
      list.sort((a, b) => b.areaSqFt - a.areaSqFt);
      break;
    case 'newest':
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case 'featured':
    default:
      list.sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
      break;
  }

  const pageSize = filters.pageSize || 6;
  const page = Math.max(1, filters.page || 1);
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const items = list.slice(start, start + pageSize);

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages,
    sourceMode: 'fixture',
  };
}

export async function fetchPropertyById(idOrSlug: string): Promise<Property> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/properties/${encodeURIComponent(idOrSlug)}`);
    return parseApiResponse<Property>(res, 'Property listing could not be found.');
  }

  await sleep(220);
  const found = getAllFixtureProperties().find(
    (p) => p.id === idOrSlug || p.slug === idOrSlug
  );
  if (!found) {
    throw new Error('This residence could not be found or is no longer listed.');
  }
  return found;
}

export async function fetchSimilarProperties(property: Property): Promise<Property[]> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/properties/${encodeURIComponent(property.id)}/similar`);
    if (res.ok) {
      return (await res.json()) as Property[];
    }
  }

  await sleep(180);
  return getAllFixtureProperties()
    .filter((p) => p.id !== property.id && p.status === 'Active')
    .sort((a, b) => {
      const aScore = (a.city === property.city ? 2 : 0) + (a.category === property.category ? 1 : 0);
      const bScore = (b.city === property.city ? 2 : 0) + (b.category === property.category ? 1 : 0);
      return bScore - aScore;
    })
    .slice(0, 3);
}

export async function fetchCities(): Promise<CitySummary[]> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/cities`);
    if (res.ok) return (await res.json()) as CitySummary[];
  }
  await sleep(140);
  const all = getAllFixtureProperties().filter((p) => p.status === 'Active');
  return FIXTURE_CITIES.map((city) => {
    const matching = all.filter((p) => p.city === city.name);
    return {
      ...city,
      propertyCount: matching.length || city.propertyCount,
      startingPriceInr:
        matching.length > 0
          ? Math.min(...matching.map((m) => m.priceInr))
          : city.startingPriceInr,
    };
  });
}

// ---------- Public Buyer Inquiry Submission & Confirmation ----------

export interface SubmitPropertyInquiryInput {
  propertyId: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  inquiryType: InquiryType;
  preferredDateTime?: string;
  financingStatus: FinancingStatus;
  notes?: string;
}

export async function submitPropertyInquiry(
  payload: SubmitPropertyInquiryInput
): Promise<InquiryConfirmation> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/inquiries`, {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return parseApiResponse<InquiryConfirmation>(res, 'Unable to submit property inquiry.');
  }

  await sleep(280);
  const prop = getAllFixtureProperties().find((p) => p.id === payload.propertyId);
  if (!prop) throw new Error('Property listing not found.');
  const nowIso = new Date().toISOString();
  const id = `INQ-${Math.floor(100 + Math.random() * 900)}`;
  const created: Inquiry = {
    id,
    propertyId: prop.id,
    propertyTitle: prop.title,
    buyerName: payload.buyerName,
    buyerEmail: payload.buyerEmail || '',
    buyerPhone: payload.buyerPhone,
    message: payload.notes || payload.inquiryType,
    createdAt: nowIso,
    status: 'New',
  };
  const current = readJson<Inquiry[]>(STORAGE_KEYS.INQUIRIES, FIXTURE_INITIAL_INQUIRIES);
  writeJson(STORAGE_KEYS.INQUIRIES, [created, ...current]);
  return {
    id,
    referenceId: `SNQ-2026-${id.slice(4)}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    inquiryType: payload.inquiryType,
    submittedAt: nowIso,
  };
}

export async function fetchInquiryConfirmation(
  idOrRef: string,
  token: string
): Promise<InquiryConfirmation> {
  if (API_BASE_URL) {
    const res = await fetch(
      `${API_BASE_URL}/inquiries/${encodeURIComponent(idOrRef)}/confirmation?token=${encodeURIComponent(token)}`
    );
    return parseApiResponse<InquiryConfirmation>(res, 'Unable to verify inquiry confirmation.');
  }
  throw new Error('Confirmation endpoint unavailable in fixture mode.');
}

// ---------- Protected Lead Management APIs ----------

export async function fetchLeads(filters: LeadFilters = {}): Promise<PaginatedLeads> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== 'all') {
      params.set(k, String(v));
    }
  });
  const res = await fetch(`${API_BASE_URL}/inquiries?${params.toString()}`, {
    headers: buildAuthHeaders(),
  });
  return parseApiResponse<PaginatedLeads>(res, 'Unable to load leads.');
}

export async function fetchLeadStats(): Promise<LeadStats> {
  const res = await fetch(`${API_BASE_URL}/inquiries/stats`, {
    headers: buildAuthHeaders(),
  });
  return parseApiResponse<LeadStats>(res, 'Unable to load lead statistics.');
}

export async function fetchLeadDetails(id: string): Promise<{
  lead: LeadInquiry;
  comments: LeadComment[];
  activities: LeadActivity[];
}> {
  const res = await fetch(`${API_BASE_URL}/inquiries/${encodeURIComponent(id)}`, {
    headers: buildAuthHeaders(),
  });
  return parseApiResponse(res, 'Unable to load lead details.');
}

export async function updateLeadStatus(id: string, leadStatus: LeadStatus): Promise<LeadInquiry> {
  const res = await fetch(`${API_BASE_URL}/inquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ leadStatus }),
  });
  const data = await parseApiResponse<{ lead: LeadInquiry }>(res, 'Unable to update lead status.');
  return data.lead;
}

export async function claimLead(id: string): Promise<LeadInquiry> {
  const res = await fetch(`${API_BASE_URL}/inquiries/${encodeURIComponent(id)}/claim`, {
    method: 'PATCH',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({}),
  });
  const data = await parseApiResponse<{ lead: LeadInquiry }>(res, 'Unable to claim lead.');
  return data.lead;
}

export async function assignLead(id: string, employeeId: string | null): Promise<LeadInquiry> {
  const res = await fetch(`${API_BASE_URL}/inquiries/${encodeURIComponent(id)}/assign`, {
    method: 'PATCH',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ employeeId }),
  });
  const data = await parseApiResponse<{ lead: LeadInquiry }>(res, 'Unable to assign lead.');
  return data.lead;
}

export async function archiveLead(id: string, archived = true): Promise<LeadInquiry> {
  const res = await fetch(`${API_BASE_URL}/inquiries/${encodeURIComponent(id)}/archive`, {
    method: 'PATCH',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ archived }),
  });
  const data = await parseApiResponse<{ lead: LeadInquiry }>(res, 'Unable to update archive status.');
  return data.lead;
}

export async function deleteLead(id: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/inquiries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseApiResponse(res, 'Unable to delete lead.');
}

export async function fetchLeadComments(id: string): Promise<LeadComment[]> {
  const res = await fetch(`${API_BASE_URL}/inquiries/${encodeURIComponent(id)}/comments`, {
    headers: buildAuthHeaders(),
  });
  const data = await parseApiResponse<{ comments: LeadComment[] }>(res, 'Unable to load comments.');
  return data.comments;
}

export async function addLeadComment(
  id: string,
  payload: { commentText: string; commentKind: CommentKind; nextFollowupDate?: string }
): Promise<LeadComment> {
  const res = await fetch(`${API_BASE_URL}/inquiries/${encodeURIComponent(id)}/comments`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseApiResponse<{ comment: LeadComment }>(res, 'Unable to save comment.');
  return data.comment;
}

export async function fetchEmployees(): Promise<EmployeeSummary[]> {
  const res = await fetch(`${API_BASE_URL}/employees`, {
    headers: buildAuthHeaders(),
  });
  const data = await parseApiResponse<{ employees: EmployeeSummary[] }>(
    res,
    'Unable to load internal employees.'
  );
  return data.employees;
}

export async function exportLeadsCsv(filters: LeadFilters = {}): Promise<void> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== 'all' && k !== 'page' && k !== 'pageSize') {
      params.set(k, String(v));
    }
  });
  const res = await fetch(`${API_BASE_URL}/inquiries/export?${params.toString()}`, {
    headers: buildAuthHeaders(),
  });
  if (!res.ok) {
    await parseApiResponse(res, 'Unable to export CSV.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `staynest-leads-${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------- Legacy-Compatible Inquiry Helpers (Buyer / Seller / Agent Dashboards) ----------

export async function submitInquiry(
  payload: Omit<Inquiry, 'id' | 'createdAt' | 'status'>
): Promise<Inquiry> {
  const confirmation = await submitPropertyInquiry({
    propertyId: payload.propertyId,
    buyerName: payload.buyerName,
    buyerPhone: payload.buyerPhone,
    buyerEmail: payload.buyerEmail,
    inquiryType: 'Ask a Question',
    financingStatus: 'Self-Funded',
    notes: payload.message,
  });
  return {
    id: confirmation.id,
    propertyId: confirmation.propertyId,
    propertyTitle: confirmation.propertyTitle,
    buyerName: payload.buyerName,
    buyerEmail: payload.buyerEmail,
    buyerPhone: payload.buyerPhone,
    message: payload.message,
    createdAt: confirmation.submittedAt,
    status: 'New',
  };
}

export async function fetchInquiries(): Promise<Inquiry[]> {
  if (API_BASE_URL) {
    if (!getAuthToken()) return [];
    const res = await fetch(`${API_BASE_URL}/inquiries?pageSize=50`, {
      headers: buildAuthHeaders(),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as PaginatedLeads;
    return data.items.map((item) => ({
      id: item.id,
      propertyId: item.propertyId,
      propertyTitle: item.propertyTitle,
      buyerName: item.buyerName,
      buyerEmail: item.buyerEmail || '',
      buyerPhone: item.buyerPhone,
      message: item.notes || item.inquiryType,
      createdAt: item.createdAt,
      status:
        item.leadStatus === 'New'
          ? 'New'
          : item.leadStatus === 'Not Interested'
          ? 'Archived'
          : 'Responded',
    }));
  }
  await sleep(180);
  return readJson<Inquiry[]>(STORAGE_KEYS.INQUIRIES, FIXTURE_INITIAL_INQUIRIES);
}

export async function updateInquiryStatus(
  id: string,
  status: Inquiry['status']
): Promise<Inquiry[]> {
  if (API_BASE_URL) {
    const mapped: LeadStatus =
      status === 'New' ? 'New' : status === 'Archived' ? 'Not Interested' : 'Contacted';
    await updateLeadStatus(id, mapped);
    return fetchInquiries();
  }
  const current = readJson<Inquiry[]>(STORAGE_KEYS.INQUIRIES, FIXTURE_INITIAL_INQUIRIES);
  const next = current.map((inq) => (inq.id === id ? { ...inq, status } : inq));
  writeJson(STORAGE_KEYS.INQUIRIES, next);
  return next;
}

// ---------- Visits & Listings ----------

export async function scheduleVisit(
  payload: Omit<VisitRequest, 'id' | 'status'>
): Promise<VisitRequest> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/visits`, {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return parseApiResponse<VisitRequest>(res, 'Failed to schedule property visit.');
  }

  await sleep(280);
  const created: VisitRequest = {
    ...payload,
    id: `VST-${Math.floor(100 + Math.random() * 900)}`,
    status: 'Pending',
  };
  const current = readJson<VisitRequest[]>(STORAGE_KEYS.VISITS, FIXTURE_INITIAL_VISITS);
  writeJson(STORAGE_KEYS.VISITS, [created, ...current]);
  return created;
}

export async function fetchVisits(): Promise<VisitRequest[]> {
  if (API_BASE_URL) {
    if (!getAuthToken()) return [];
    const res = await fetch(`${API_BASE_URL}/visits`, {
      headers: buildAuthHeaders(),
    });
    if (res.ok) return (await res.json()) as VisitRequest[];
    return [];
  }
  await sleep(180);
  return readJson<VisitRequest[]>(STORAGE_KEYS.VISITS, FIXTURE_INITIAL_VISITS);
}

export async function updateVisitStatus(
  id: string,
  status: VisitRequest['status']
): Promise<VisitRequest[]> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/visits/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status }),
    });
    await parseApiResponse(res, 'Failed to update visit.');
    return fetchVisits();
  }
  const current = readJson<VisitRequest[]>(STORAGE_KEYS.VISITS, FIXTURE_INITIAL_VISITS);
  const next = current.map((v) => (v.id === id ? { ...v, status } : v));
  writeJson(STORAGE_KEYS.VISITS, next);
  return next;
}

export async function createPropertyListing(
  input: Omit<Property, 'id' | 'slug' | 'pricePerSqFt' | 'createdAt' | 'isFixture'>
): Promise<Property> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/properties`, {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    return parseApiResponse<Property>(res, 'Failed to create listing.');
  }

  await sleep(300);
  const id = `SN-NEW-${Math.floor(200 + Math.random() * 800)}`;
  const slug = `${input.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.toLowerCase()}`;
  const created: Property = {
    ...input,
    id,
    slug,
    pricePerSqFt: Math.round(input.priceInr / Math.max(1, input.areaSqFt)),
    createdAt: new Date().toISOString(),
    isFixture: true,
  };
  const current = readJson<Property[]>(STORAGE_KEYS.PROPERTIES, []);
  writeJson(STORAGE_KEYS.PROPERTIES, [created, ...current]);
  return created;
}

export async function updatePropertyModeration(
  propertyId: string,
  patch: { verification?: VerificationStatus; status?: ListingStatus }
): Promise<void> {
  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/properties/${encodeURIComponent(propertyId)}`, {
      method: 'PATCH',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(patch),
    });
    await parseApiResponse(res, 'Failed to update moderation status.');
    return;
  }

  await sleep(200);
  const overrides = readJson<Record<string, Partial<Property>>>(STORAGE_KEYS.OVERRIDES, {});
  overrides[propertyId] = { ...overrides[propertyId], ...patch };
  writeJson(STORAGE_KEYS.OVERRIDES, overrides);
}

// ---------- Auth Endpoints ----------

export interface PhoneOtpIdentity {
  purpose: 'login' | 'register';
  name: string;
  email: string;
  phone: string;
  role?: 'buyer' | 'seller';
  city?: string;
}

interface AuthResult {
  user: AuthUser;
  token: string;
}

function getAuthApiUrl(path: string): string {
  if (!API_BASE_URL) {
    throw new Error('Authentication requires the configured StayNest API.');
  }
  return `${API_BASE_URL}/auth/${path}`;
}

export async function requestPhoneOtp(params: PhoneOtpIdentity): Promise<{ message: string }> {
  const res = await fetch(getAuthApiUrl('otp/request'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiResponse<{ message: string }>(res, 'Unable to send a verification code.');
}

export async function verifyPhoneOtp(
  params: PhoneOtpIdentity & { otp: string }
): Promise<AuthResult> {
  const res = await fetch(getAuthApiUrl('otp/verify'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiResponse<AuthResult>(res, 'Unable to verify your mobile number.');
}

export async function adminLogin(email: string, password: string): Promise<AuthResult> {
  const res = await fetch(getAuthApiUrl('admin-login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseApiResponse<AuthResult>(res, 'Administrator sign-in failed.');
}
