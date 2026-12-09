import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

interface Schemas { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }

/** Parses and REPLACES body/query/params with the validated (and stripped/coerced) values. */
export const validate = (s: Schemas) => (req: Request, _res: Response, next: NextFunction) => {
  try {
    if (s.params) req.params = s.params.parse(req.params);
    if (s.query) (req as { query: unknown }).query = s.query.parse(req.query);
    if (s.body) req.body = s.body.parse(req.body ?? {});
    next();
  } catch (e) {
    next(e);
  }
};

export const bodyOf = <T>(req: Request) => req.body as T;
export const queryOf = <T>(req: Request) => req.query as unknown as T;
