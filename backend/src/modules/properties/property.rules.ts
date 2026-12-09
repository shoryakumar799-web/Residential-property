import { Prisma } from '@prisma/client';

export type Issue = { field: string; message: string };
type P = Record<string, unknown>;

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
export const MIN_IMAGES_TO_SUBMIT = 3;
export const MAX_IMAGES = 20;

/** Cross-field rules that zod cannot express. `submit` mode adds the completeness checks required for review. */
export function ruleIssues(p: P, mode: 'draft' | 'submit'): Issue[] {
  const out: Issue[] = [];
  const add = (field: string, message: string) => out.push({ field, message });
  const cat = p.category as string;
  const isPlot = cat === 'RESIDENTIAL_PLOT';

  if (p.reraApplicable && !p.reraNumber) add('reraNumber', 'RERA number is required when RERA is applicable');
  const fl = num(p.floorNumber), tf = num(p.totalFloors);
  if (fl !== null && tf !== null && fl > tf) add('floorNumber', 'Floor number cannot exceed total floors');
  const carpet = num(p.carpetArea), built = num(p.builtUpArea);
  if (carpet !== null && built !== null && carpet > built) add('carpetArea', 'Carpet area cannot exceed built-up area');
  if ((p.latitude == null) !== (p.longitude == null)) add('latitude', 'Latitude and longitude must be provided together');

  if (isPlot) {
    for (const f of ['bedrooms', 'bathrooms', 'carpetArea', 'builtUpArea', 'floorNumber', 'totalFloors', 'furnishing'])
      if (p[f] != null) add(f, 'Not applicable to residential plots');
  } else if (num(p.plotArea) !== null && !['HOUSE', 'VILLA', 'DUPLEX'].includes(cat)) {
    add('plotArea', 'Plot area applies only to houses, villas, duplexes and residential plots');
  }

  if (mode === 'submit') {
    const need = (f: string, label = f) => {
      if (p[f] == null || p[f] === '') add(f, `${label} is required before submitting for review`);
    };
    need('latitude');
    need('longitude');
    need('ownershipType', 'Ownership type');
    if (isPlot) need('plotArea', 'Plot area');
    else {
      need('bedrooms');
      need('bathrooms');
      need('furnishing');
      need('constructionAgeYears', 'Construction age');
      if (carpet === null && built === null) add('carpetArea', 'Carpet area or built-up area is required before submitting for review');
      if (['APARTMENT', 'FLAT', 'PENTHOUSE'].includes(cat)) {
        need('floorNumber', 'Floor number');
        need('totalFloors', 'Total floors');
      }
    }
  }
  return out;
}

/** Edits to these fields on a PUBLISHED listing send it back to review. Price, parking, furnishing and amenities do not. */
export const MATERIAL_KEYS = [
  'title', 'description', 'category', 'bedrooms', 'bathrooms', 'carpetArea', 'builtUpArea', 'plotArea',
  'constructionAgeYears', 'floorNumber', 'totalFloors', 'addressLine1', 'addressLine2', 'locality', 'city',
  'state', 'pinCode', 'latitude', 'longitude', 'ownershipType', 'ownershipNotes', 'reraApplicable', 'reraNumber', 'reraValidUntil',
] as const;

export const norm = (v: unknown): unknown =>
  v instanceof Prisma.Decimal ? v.toNumber() : v instanceof Date ? v.toISOString() : v === undefined ? null : v;
export const changed = (a: unknown, b: unknown) => JSON.stringify(norm(a)) !== JSON.stringify(norm(b));
