import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

/** The token only identifies the user; their role and privileges are loaded fresh on each request. */
export interface AuthPayload {
  sub: number;
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): AuthPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  if (typeof decoded === 'string') throw new Error('Invalid token payload');
  return { sub: Number(decoded.sub) };
}
