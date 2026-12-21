import { Router, type Request } from 'express';
import { Op, type Transaction } from 'sequelize';
import { z } from 'zod';
import { authenticate, requireAnyPermission, requirePermission } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { Role, RolePermission, User, sequelize } from '../../models';
import { ApiError } from '../../utils/ApiError';
import {
  isWithin,
  MODULE_KEYS,
  MODULES,
  normalizePermissions,
  PERMISSION_ACTIONS,
  type PermissionMap,
} from './permissions';

/**
 * Roles & Permissions
 *   GET    /roles        all roles with their privileges and user counts (+ the module list in meta)
 *   POST   /roles        create a role
 *   PUT    /roles/:id    rename / change privileges (not the built-in Administrator)
 *   DELETE /roles/:id    delete a role that no user has (not the built-in Administrator)
 *
 * Someone who is not an Administrator can only grant privileges they hold themselves,
 * and cannot change the role they are signed in with, so they can't raise their own access.
 */
const router = Router();
router.use(authenticate);

const idParams = z.object({ id: z.coerce.number().int().positive() });
const flags = z.object({ view: z.boolean(), create: z.boolean(), edit: z.boolean() }).partial();
const roleSchema = z.object({
  name: z.string().trim().min(1, 'Enter a role name').max(60),
  description: z.string().trim().max(255).nullish(),
  permissions: z.record(z.string(), flags).default({}),
});
type RoleInput = z.infer<typeof roleSchema>;

const permissionInclude = [{ model: RolePermission, as: 'permissions' }];

function roleDto(role: Role, userCount: number) {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissions: role.permissionMap(),
    userCount,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

async function userCounts(roleIds: number[]) {
  const rows = (await User.findAll({
    attributes: ['roleId', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
    where: { roleId: roleIds },
    group: ['roleId'],
    raw: true,
  })) as unknown as Array<{ roleId: number; count: number | string }>;
  return new Map(rows.map((r) => [r.roleId, Number(r.count)]));
}

async function checkName(name: string, exceptId?: number) {
  const clash = await Role.findOne({ where: { name, ...(exceptId ? { id: { [Op.ne]: exceptId } } : {}) } });
  if (clash) throw ApiError.conflict(`A role named “${name}” already exists`);
}

function checkGrant(req: Request, permissions: PermissionMap) {
  const me = req.user!;
  if (!me.isAdmin && !isWithin(permissions, me.permissions)) {
    throw ApiError.forbidden('You can only grant privileges that your own role has');
  }
}

async function savePermissions(roleId: number, permissions: PermissionMap, transaction: Transaction) {
  await RolePermission.destroy({ where: { roleId }, transaction });
  const rows = MODULE_KEYS.filter((k) => PERMISSION_ACTIONS.some((a) => permissions[k][a])).map((k) => ({
    roleId,
    module: k,
    canView: permissions[k].view,
    canCreate: permissions[k].create,
    canEdit: permissions[k].edit,
  }));
  if (rows.length) await RolePermission.bulkCreate(rows, { transaction });
}

async function loadRole(id: number) {
  const role = await Role.findByPk(id, { include: permissionInclude });
  if (!role) throw ApiError.notFound('Role not found');
  return role;
}

/** GET /roles  - also used by User Management to fill the role picker */
router.get(
  '/',
  requireAnyPermission(['roles', 'view'], ['users', 'view'], ['users', 'create'], ['users', 'edit']),
  async (_req, res) => {
    const roles = await Role.findAll({
      include: permissionInclude,
      order: [
        ['isSystem', 'DESC'],
        ['name', 'ASC'],
      ],
    });
    const counts = await userCounts(roles.map((r) => r.id));
    res.json({ data: roles.map((r) => roleDto(r, counts.get(r.id) ?? 0)), meta: { modules: MODULES } });
  },
);

/** POST /roles  { name, description, permissions: { products: { view, create, edit }, ... } } */
router.post('/', requirePermission('roles', 'create'), validate({ body: roleSchema }), async (req, res) => {
  const d = req.body as RoleInput;
  const permissions = normalizePermissions(d.permissions);
  checkGrant(req, permissions);
  await checkName(d.name);

  const id = await sequelize.transaction(async (t) => {
    const role = await Role.create({ name: d.name, description: d.description || null }, { transaction: t });
    await savePermissions(role.id, permissions, t);
    return role.id;
  });
  res.status(201).json({ data: roleDto(await loadRole(id), 0) });
});

/** PUT /roles/:id */
router.put(
  '/:id',
  requirePermission('roles', 'edit'),
  validate({ params: idParams, body: roleSchema }),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof idParams>;
    const d = req.body as RoleInput;
    const role = await loadRole(id);
    if (role.isSystem) throw ApiError.badRequest('The Administrator role always has full access and cannot be changed');
    if (!req.user!.isAdmin && role.id === req.user!.roleId)
      throw ApiError.forbidden('You cannot change the role you are signed in with');

    const permissions = normalizePermissions(d.permissions);
    checkGrant(req, permissions);
    await checkName(d.name, id);

    await sequelize.transaction(async (t) => {
      await role.update({ name: d.name, description: d.description || null }, { transaction: t });
      await savePermissions(id, permissions, t);
    });
    const counts = await userCounts([id]);
    res.json({ data: roleDto(await loadRole(id), counts.get(id) ?? 0) });
  },
);

/** DELETE /roles/:id  - only when no user has the role */
router.delete('/:id', requirePermission('roles', 'edit'), validate({ params: idParams }), async (_req, res) => {
  const { id } = res.locals.params as z.infer<typeof idParams>;
  const role = await loadRole(id);
  if (role.isSystem) throw ApiError.badRequest('The Administrator role cannot be deleted');
  const users = await User.count({ where: { roleId: id } });
  if (users)
    throw ApiError.conflict(
      `${users} user${users === 1 ? ' has' : 's have'} this role. Move them to another role first.`,
    );
  await role.destroy();
  res.status(204).end();
});

export default router;
