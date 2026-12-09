export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const E = {
  badRequest: (m: string, d?: unknown) => new AppError(400, 'BAD_REQUEST', m, d),
  unauthorized: (m = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', m),
  forbidden: (m = 'You do not have permission to perform this action') => new AppError(403, 'FORBIDDEN', m),
  notFound: (m = 'Resource not found') => new AppError(404, 'NOT_FOUND', m),
  conflict: (m: string, code = 'CONFLICT') => new AppError(409, code, m),
  unprocessable: (m: string, d?: unknown) => new AppError(422, 'UNPROCESSABLE', m, d),
  tooMany: (m: string, code = 'RATE_LIMITED') => new AppError(429, code, m),
};
