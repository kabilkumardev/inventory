import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { verifyToken } from '../utils/jwt';

/** Requires a valid `Authorization: Bearer <token>` header. */
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(ApiError.unauthorized('Missing token'));

  try {
    const payload = verifyToken(header.slice(7));
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch {
    next(ApiError.unauthorized('Invalid or expired token'));
  }
}

/** Use after `authenticate`. Example: requireRole('admin', 'manager') */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
    next();
  };
}
