/** Mirrors backend/src/modules/roles/permissions.ts */
export type PermissionAction = 'view' | 'create' | 'edit'
export type ModuleKey = 'dashboard' | 'products' | 'inventory' | 'scan' | 'billing' | 'sales' | 'masters' | 'users' | 'roles'
export type ModulePermission = Record<PermissionAction, boolean>
export type PermissionMap = Record<ModuleKey, ModulePermission>

/** A module as the role editor shows it; a null hint means the module has no such privilege. */
export interface ModuleInfo {
  key: ModuleKey
  label: string
  hints: Record<PermissionAction, string | null>
}

export const PERMISSION_ACTIONS: PermissionAction[] = ['view', 'create', 'edit']
export const ACTION_LABELS: Record<PermissionAction, string> = { view: 'View', create: 'Create', edit: 'Edit' }

/** Admin pages in sidebar order. Each page is its module's key, and needs that module's View privilege. */
export const ADMIN_PAGES: Array<{ path: ModuleKey; label: string }> = [
  { path: 'dashboard', label: 'Dashboard' },
  { path: 'products', label: 'Product Management' },
  { path: 'inventory', label: 'Inventory' },
  { path: 'scan', label: 'Barcode Scan' },
  { path: 'billing', label: 'Billing / POS' },
  { path: 'sales', label: 'Sales History' },
  { path: 'masters', label: 'Masters / Settings' },
  { path: 'users', label: 'User Management' },
  { path: 'roles', label: 'Roles & Permissions' },
]

export interface RoleRef {
  id: number
  name: string
  /** The built-in Administrator: full access, cannot be edited */
  isSystem: boolean
}

export interface SessionUser {
  id: number
  name: string
  email: string
  role: RoleRef
  permissions: PermissionMap
}

export function can(user: SessionUser | null | undefined, module: ModuleKey, action: PermissionAction = 'view'): boolean {
  return !!user && (user.role.isSystem || !!user.permissions?.[module]?.[action])
}

/** Where to send a user after sign-in: the first page their role can view. */
export function homePath(user: SessionUser | null | undefined): string {
  const first = ADMIN_PAGES.find((page) => can(user, page.path))
  return first ? `/admin/${first.path}` : '/admin/no-access'
}

/**
 * Whether the signed-in user may hand out this privilege set (to a role, or by assigning a role).
 * Mirrors the backend: an Administrator can grant anything, anyone else only what they hold.
 */
export function canGrant(user: SessionUser | null | undefined, permissions: PermissionMap, isSystemRole = false): boolean {
  if (!user) return false
  if (user.role.isSystem) return true
  if (isSystemRole) return false
  return (Object.keys(permissions) as ModuleKey[]).every((module) =>
    PERMISSION_ACTIONS.every((action) => !permissions[module]?.[action] || can(user, module, action)))
}

export function emptyPermissions(modules: ModuleKey[]): PermissionMap {
  return Object.fromEntries(modules.map((module) => [module, { view: false, create: false, edit: false }])) as PermissionMap
}
