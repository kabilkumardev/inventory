import type { NextFunction, Request, Response } from 'express';
import { Role, RolePermission, User } from '../models';
import type { ModuleKey, PermissionAction, PermissionMap } from '../modules/roles/permissions';
import { ApiError } from '../utils/ApiError';
import { verifyToken } from '../utils/jwt';

export interface AuthUser {
  id: number;
  roleId: number;
  roleName: string;
  /** The built-in Administrator role */
  isAdmin: boolean;
  permissions: PermissionMap;
}

/** Loads a user with their role and privileges; null if missing or deactivated. */
export async function loadAuthUser(id: number): Promise<{ user: User; auth: AuthUser } | null> {
  const user = await User.findByPk(id, {
    include: [{ model: Role, as: 'role', include: [{ model: RolePermission, as: 'permissions' }] }],
  });
  if (!user || !user.isActive || !user.role) return null;
  return {
    user,
    auth: {
      id: user.id,
      roleId: user.role.id,
      roleName: user.role.name,
      isAdmin: user.role.isSystem,
      permissions: user.role.permissionMap(),
    },
  };
}

/**
 * Requires a valid `Authorization: Bearer <token>` header.
 * The role and privileges are read from the database on every request, so a role change
 * or a deactivated account takes effect immediately instead of when the token expires.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(ApiError.unauthorized('Missing token'));

  let userId: number;
  try {
    userId = verifyToken(header.slice(7)).sub;
  } catch {
    return next(ApiError.unauthorized('Invalid or expired token'));
  }
  const loaded = await loadAuthUser(userId);
  if (!loaded) return next(ApiError.unauthorized('Account not found or deactivated'));
  req.user = loaded.auth;
  next();
}

/** True if the signed-in user has this privilege on this module. */
export function can(user: AuthUser | undefined, module: ModuleKey, action: PermissionAction): boolean {
  return !!user && (user.isAdmin || user.permissions[module][action]);
}

/** Use after `authenticate`. Example: requirePermission('products', 'create') */
export function requirePermission(module: ModuleKey, action: PermissionAction) {
  return requireAnyPermission([module, action]);
}

/** Passes if the user has at least one of the given privileges. */
export function requireAnyPermission(...checks: Array<[ModuleKey, PermissionAction]>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!checks.some(([module, action]) => can(req.user, module, action))) {
      return next(ApiError.forbidden('You do not have permission to do this'));
    }
    next();
  };
}
