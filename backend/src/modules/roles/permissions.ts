/**
 * Modules and privileges for roles & permissions.
 *
 * Every role gets View / Create / Edit per module. What each privilege unlocks is described in `hints`;
 * the role editor shows these hints so the admin knows what they are granting.
 * The built-in Administrator role (roles.is_system = 1) always has every privilege.
 */
export const PERMISSION_ACTIONS = ['view', 'create', 'edit'] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const MODULES = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    hints: { view: 'See sales and stock analytics', create: null, edit: null },
  },
  {
    key: 'products',
    label: 'Product Management',
    hints: { view: 'See the product list', create: 'Add new products', edit: 'Edit and delete products' },
  },
  {
    key: 'inventory',
    label: 'Inventory',
    hints: {
      view: 'See stock levels',
      create: 'Record sales (−) from the stock list',
      edit: 'Stock in, damaged, adjustments and stock counts',
    },
  },
  {
    key: 'scan',
    label: 'Barcode Scan',
    hints: { view: 'Look up a barcode', create: 'Sale / Stock Out scans', edit: 'Stock In scans' },
  },
  {
    key: 'billing',
    label: 'Billing / POS',
    hints: { view: 'Open the POS', create: 'Create bills and take payment', edit: 'Give discounts on bills' },
  },
  {
    key: 'sales',
    label: 'Sales History',
    hints: { view: 'See invoices and reprint receipts', create: null, edit: null },
  },
  {
    key: 'masters',
    label: 'Masters / Settings',
    hints: { view: 'See lookup values', create: 'Add brands, colours, sizes…', edit: 'Rename and remove lookup values' },
  },
  {
    key: 'users',
    label: 'User Management',
    hints: { view: 'See staff accounts', create: 'Create users', edit: 'Edit users, change roles, deactivate' },
  },
  {
    key: 'roles',
    label: 'Roles & Permissions',
    hints: { view: 'See roles', create: 'Create roles', edit: 'Edit and delete roles' },
  },
] as const satisfies ReadonlyArray<{
  key: string;
  label: string;
  hints: Record<PermissionAction, string | null>;
}>;

export type ModuleKey = (typeof MODULES)[number]['key'];
export const MODULE_KEYS = MODULES.map((m) => m.key) as ModuleKey[];

export type ModulePermission = Record<PermissionAction, boolean>;
export type PermissionMap = Record<ModuleKey, ModulePermission>;

const none = (): ModulePermission => ({ view: false, create: false, edit: false });
const all = (): ModulePermission => ({ view: true, create: true, edit: true });

/** Every module with no privileges, so callers never see a missing key. */
export const emptyPermissions = (): PermissionMap =>
  Object.fromEntries(MODULE_KEYS.map((k) => [k, none()])) as PermissionMap;

export const fullPermissions = (): PermissionMap =>
  Object.fromEntries(MODULE_KEYS.map((k) => [k, all()])) as PermissionMap;

/**
 * Cleans a permission map coming from the role editor:
 * unknown modules are dropped, privileges a module doesn't offer are cleared,
 * and Create / Edit imply View.
 */
export function normalizePermissions(input: Partial<Record<string, Partial<ModulePermission>>>): PermissionMap {
  const result = emptyPermissions();
  for (const m of MODULES) {
    const p = input[m.key];
    if (!p) continue;
    const create = !!p.create && m.hints.create !== null;
    const edit = !!p.edit && m.hints.edit !== null;
    result[m.key] = { view: !!p.view || create || edit, create, edit };
  }
  return result;
}

/** True if every privilege in `wanted` is also in `held`. */
export function isWithin(wanted: PermissionMap, held: PermissionMap): boolean {
  return MODULE_KEYS.every((k) =>
    PERMISSION_ACTIONS.every((a) => !wanted[k][a] || held[k][a]),
  );
}
