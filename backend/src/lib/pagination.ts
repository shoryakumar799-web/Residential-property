import { z } from 'zod';

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type Pagination = z.infer<typeof paginationQuery>;

export const pageArgs = (p: Pagination) => ({ skip: (p.page - 1) * p.limit, take: p.limit });
export const pageMeta = (p: Pagination, total: number) => ({
  page: p.page,
  limit: p.limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / p.limit)),
});

/** `a,b` or repeated `a=1&a=2` → array. */
export const csv = <T extends z.ZodTypeAny>(inner: T) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : v),
    z.array(inner).min(1).max(20),
  );

export const boolQuery = z.enum(['true', 'false']).transform((v) => v === 'true');
export const idParam = z.object({ id: z.string().uuid() });
