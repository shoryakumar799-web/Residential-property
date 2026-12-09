import { DocumentType, Furnishing, ListingStatus, OwnershipType, PropertyCategory } from '@prisma/client';
import { z } from 'zod';
import { boolQuery, csv, paginationQuery } from '../../lib/pagination';

const pos = (max: number) => z.number().finite().positive().max(max);
const int = (min: number, max: number) => z.number().int().min(min).max(max);

// Server-controlled fields (status, verificationStatus, featuredUntil, ownerId, agencyId, viewCount, ...)
// are absent on purpose: the schemas are .strict(), so sending them is a 400, not a silent no-op.
const fields = {
  title: z.string().trim().min(10).max(200),
  description: z.string().trim().min(30).max(5000),
  category: z.nativeEnum(PropertyCategory),
  price: pos(100_000_000_000),
  bedrooms: int(0, 50).nullish(),
  bathrooms: int(0, 50).nullish(),
  carpetArea: pos(10_000_000).nullish(),
  builtUpArea: pos(10_000_000).nullish(),
  plotArea: pos(100_000_000).nullish(),
  furnishing: z.nativeEnum(Furnishing).nullish(),
  constructionAgeYears: int(0, 200).nullish(),
  floorNumber: int(-5, 200).nullish(),
  totalFloors: int(1, 200).nullish(),
  coveredParking: int(0, 50).optional(),
  openParking: int(0, 50).optional(),
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).nullish(),
  locality: z.string().trim().max(120).nullish(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pinCode: z.string().regex(/^[1-9][0-9]{5}$/, 'PIN code must be 6 digits'),
  latitude: z.number().min(6).max(37.5).nullish(), // India bounding box
  longitude: z.number().min(68).max(97.5).nullish(),
  ownershipType: z.nativeEnum(OwnershipType).nullish(),
  ownershipNotes: z.string().trim().max(1000).nullish(),
  reraApplicable: z.boolean().optional(),
  reraNumber: z.string().trim().min(5).max(50).nullish(),
  reraValidUntil: z.coerce.date().nullish(),
  amenityIds: z.array(z.string().uuid()).max(50).optional(),
  assignedAgentId: z.string().uuid().nullish(), // agency owner/manager only; checked in the service
};

export const createPropertySchema = z.object(fields).strict();
export const updatePropertySchema = z
  .object(fields)
  .partial()
  .strict()
  .refine((o) => Object.keys(o).length > 0, 'At least one field is required');

export const rejectSchema = z.object({ reason: z.string().trim().min(10).max(1000) }).strict();

export const imagePatchSchema = z
  .object({ caption: z.string().trim().max(200).nullish(), position: int(0, 100).optional(), isPrimary: z.literal(true).optional() })
  .strict()
  .refine((o) => Object.keys(o).length > 0, 'At least one field is required');

export const documentUploadSchema = z.object({ type: z.nativeEnum(DocumentType) }).strict();

const range = (s: z.ZodNumber) => s.optional();
export const searchSchema = paginationQuery
  .extend({
    q: z.string().trim().min(1).max(100).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    locality: z.string().trim().max(120).optional(),
    pinCode: z.string().regex(/^\d{6}$/).optional(),
    category: csv(z.nativeEnum(PropertyCategory)).optional(),
    minPrice: range(z.coerce.number().nonnegative()),
    maxPrice: range(z.coerce.number().nonnegative()),
    minBedrooms: range(z.coerce.number().int().min(0)),
    maxBedrooms: range(z.coerce.number().int().min(0)),
    minBathrooms: range(z.coerce.number().int().min(0)),
    furnishing: csv(z.nativeEnum(Furnishing)).optional(),
    minArea: range(z.coerce.number().nonnegative()), // sq ft: carpet area, or plot area for plots
    maxArea: range(z.coerce.number().nonnegative()),
    maxAge: range(z.coerce.number().int().min(0)), // max construction age in years
    hasParking: boolQuery.optional(),
    ownershipType: csv(z.nativeEnum(OwnershipType)).optional(),
    rera: boolQuery.optional(),
    verifiedOnly: boolQuery.optional(),
    amenities: csv(z.string().regex(/^[a-z0-9-]+$/)).optional(), // amenity slugs; ALL must match
    lat: range(z.coerce.number().min(-90).max(90)),
    lng: range(z.coerce.number().min(-180).max(180)),
    radiusKm: range(z.coerce.number().positive().max(200)),
    sort: z.enum(['relevance', 'newest', 'price_asc', 'price_desc', 'area_desc']).default('relevance'),
  })
  .refine((q) => [q.lat, q.lng, q.radiusKm].every((v) => v === undefined) || [q.lat, q.lng, q.radiusKm].every((v) => v !== undefined), {
    message: 'lat, lng and radiusKm must be provided together',
    path: ['lat'],
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, { message: 'minPrice cannot exceed maxPrice', path: ['minPrice'] });

export const mineQuerySchema = paginationQuery.extend({
  status: z.nativeEnum(ListingStatus).optional(),
  q: z.string().trim().max(100).optional(),
});

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;
export type SearchQuery = z.infer<typeof searchSchema>;
