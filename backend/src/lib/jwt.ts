import jwt from 'jsonwebtoken';
import { env } from '../config/env';

const ISS = 'staynest-api';
const AUD = 'staynest-clients';

export interface AccessClaims { sub: string; tv: number }

export const signAccess = (userId: string, tokenVersion: number) =>
  jwt.sign({ tv: tokenVersion }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    issuer: ISS,
    audience: AUD,
    algorithm: 'HS256',
    expiresIn: `${env.ACCESS_TOKEN_TTL_MIN}m`,
  });

export function verifyAccess(token: string): AccessClaims {
  const p = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: ISS, audience: AUD, algorithms: ['HS256'] });
  if (typeof p === 'string' || !p.sub || typeof p.tv !== 'number') throw new Error('bad claims');
  return { sub: p.sub, tv: p.tv };
}
// NOTE: the token deliberately carries NO role. Role, status and agency membership are loaded from the DB on every request.
