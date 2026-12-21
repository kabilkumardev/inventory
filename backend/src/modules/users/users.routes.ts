import bcrypt from 'bcryptjs';
import { Router, type Request } from 'express';
import { Op, WhereOptions } from 'sequelize';
import { z } from 'zod';
import { authenticate, requirePermission } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { Role, RolePermission, User } from '../../models';
import { ApiError } from '../../utils/ApiError';
import { isWithin } from '../roles/permissions';

/**
 * User Management
 *   GET  /users       list staff accounts (search name / email / phone / employee code, filter by role & status)
 *   POST /users       create a user and assign a role
 *   PUT  /users/:id   edit a user, change their role, activate / deactivate, reset the password
 *
 * Password hashes are never returned: the User model's default scope excludes them.
 * Someone who is not an Administrator can only assign roles whose privileges they hold themselves.
 */
const router = Router();
router.use(authenticate);

const fkId = z.coerce.number().int().positive();
const idParams = z.object({ id: fkId });
const blankToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

const listQuery = z.object({
  q: z.string().trim().optional(),
  roleId: fkId.optional(),
  status: z.enum(['active', 'inactive']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const userFields = {
  name: z.string().trim().min(1, 'Enter a name').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(160),
  phone: z.preprocess(blankToNull, z.string().trim().max(20).nullable()).optional(),
  employeeCode: z.preprocess(blankToNull, z.string().trim().max(30).nullable()).optional(),
  incentivePercent: z.coerce.number().min(0).max(100).default(0),
  roleId: fkId,
  isActive: z.boolean().default(true),
};
const password = z.string().min(8, 'Password must be at least 8 characters').max(100);

const createSchema = z.object({ ...userFields, password });
/** Leave password out (or blank) to keep the current one. */
const updateSchema = z.object({
  ...userFields,
  password: z.preprocess((v) => (v === '' ? undefined : v), password.optional()),
});

const roleInclude = { model: Role, as: 'role', attributes: ['id', 'name', 'isSystem'] };

/** The role must exist, and a non-Administrator may only hand out privileges they have. */
async function checkAssignableRole(req: Request, roleId: number) {
  const role = await Role.findByPk(roleId, { include: [{ model: RolePermission, as: 'permissions' }] });
  if (!role) throw ApiError.badRequest('Choose a valid role');
  const me = req.user!;
  if (!me.isAdmin && (role.isSystem || !isWithin(role.permissionMap(), me.permissions))) {
    throw ApiError.forbidden('You can only assign roles that have no more access than your own');
  }
  return role;
}

async function checkUnique(email: string, employeeCode: string | null | undefined, exceptId?: number) {
  const notMe = exceptId ? { id: { [Op.ne]: exceptId } } : {};
  if (await User.findOne({ where: { email, ...notMe } }))
    throw ApiError.conflict(`Another user already uses ${email}`);
  if (employeeCode && (await User.findOne({ where: { employeeCode, ...notMe } })))
    throw ApiError.conflict(`Employee code ${employeeCode} is already used`);
}

async function activeAdministrators() {
  return User.count({ where: { isActive: true }, include: [{ ...roleInclude, where: { isSystem: true } }] });
}

/** GET /users?q=&roleId=&status=&page=&limit= */
router.get('/', requirePermission('users', 'view'), validate({ query: listQuery }), async (_req, res) => {
  const { q, roleId, status, page, limit } = res.locals.query as z.infer<typeof listQuery>;

  const where: WhereOptions<User> = {};
  if (roleId) Object.assign(where, { roleId });
  if (status) Object.assign(where, { isActive: status === 'active' });
  if (q) {
    const like = { [Op.like]: `%${q}%` };
    Object.assign(where, {
      [Op.or]: [{ name: like }, { email: like }, { phone: like }, { employeeCode: like }],
    });
  }

  const { rows, count } = await User.findAndCountAll({
    where,
    include: [roleInclude],
    order: [
      ['isActive', 'DESC'],
      ['name', 'ASC'],
    ],
    limit,
    offset: (page - 1) * limit,
  });

  res.json({ data: rows, meta: { page, limit, total: count } });
});

/** POST /users  { name, email, password, roleId, phone?, employeeCode?, incentivePercent?, isActive? } */
router.post('/', requirePermission('users', 'create'), validate({ body: createSchema }), async (req, res) => {
  const d = req.body as z.infer<typeof createSchema>;
  await checkAssignableRole(req, d.roleId);
  await checkUnique(d.email, d.employeeCode);

  const user = await User.create({
    name: d.name,
    email: d.email,
    phone: d.phone ?? null,
    employeeCode: d.employeeCode ?? null,
    incentivePercent: d.incentivePercent.toFixed(2),
    roleId: d.roleId,
    isActive: d.isActive,
    passwordHash: await bcrypt.hash(d.password, 10),
  });
  res.status(201).json({ data: await User.findByPk(user.id, { include: [roleInclude] }) });
});

/** PUT /users/:id  - same fields as create; password optional */
router.put(
  '/:id',
  requirePermission('users', 'edit'),
  validate({ params: idParams, body: updateSchema }),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof idParams>;
    const d = req.body as z.infer<typeof updateSchema>;
    const me = req.user!;

    const user = await User.findByPk(id, { include: [roleInclude] });
    if (!user) throw ApiError.notFound('User not found');

    if (user.role?.isSystem && !me.isAdmin)
      throw ApiError.forbidden('Only an Administrator can edit an Administrator');
    if (user.id === me.id && (!d.isActive || d.roleId !== user.roleId))
      throw ApiError.badRequest('You cannot deactivate yourself or change your own role');

    const newRole = d.roleId !== user.roleId ? await checkAssignableRole(req, d.roleId) : user.role!;
    // Keep at least one active Administrator so nobody is locked out
    const losesAdmin = user.role?.isSystem && user.isActive && (!d.isActive || !newRole.isSystem);
    if (losesAdmin && (await activeAdministrators()) <= 1)
      throw ApiError.badRequest('This is the last active Administrator. Make someone else an Administrator first.');

    await checkUnique(d.email, d.employeeCode, id);
    await user.update({
      name: d.name,
      email: d.email,
      phone: d.phone ?? null,
      employeeCode: d.employeeCode ?? null,
      incentivePercent: d.incentivePercent.toFixed(2),
      roleId: d.roleId,
      isActive: d.isActive,
      ...(d.password ? { passwordHash: await bcrypt.hash(d.password, 10) } : {}),
    });
    res.json({ data: await User.findByPk(id, { include: [roleInclude] }) });
  },
);

export default router;
