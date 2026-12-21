import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, loadAuthUser, type AuthUser } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { User } from '../../models';
import { ApiError } from '../../utils/ApiError';
import { signToken } from '../../utils/jwt';

const router = Router();

/** The signed-in user as the frontend needs it: profile, role and privileges. */
function sessionUser(user: User, auth: AuthUser) {
  const { passwordHash: _omit, role: _role, ...profile } = user.toJSON() as User & { role?: unknown };
  return {
    ...profile,
    role: { id: auth.roleId, name: auth.roleName, isSystem: auth.isAdmin },
    permissions: auth.permissions,
  };
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', validate({ body: loginSchema }), async (req, res) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;

  const user = await User.scope('withPassword').findOne({ where: { email } });
  const ok = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
  if (!user || !ok) throw ApiError.unauthorized('Invalid email or password');

  const loaded = await loadAuthUser(user.id);
  if (!loaded) throw ApiError.unauthorized('Invalid email or password');

  const token = signToken({ sub: user.id });
  res.json({ token, user: sessionUser(loaded.user, loaded.auth) });
});

router.get('/me', authenticate, async (req, res) => {
  const loaded = await loadAuthUser(req.user!.id);
  if (!loaded) throw ApiError.unauthorized();
  res.json({ user: sessionUser(loaded.user, loaded.auth) });
});

export default router;
