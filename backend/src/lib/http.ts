import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Forward async errors to the error middleware (Express 4 does not do this itself). */
export const ah =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export const ok = (res: Response, data: unknown, meta?: unknown) =>
  res.status(200).json(meta === undefined ? { data } : { data, meta });
export const created = (res: Response, data: unknown) => res.status(201).json({ data });
export const param = (req: Request, name: string) => String(req.params[name]);
