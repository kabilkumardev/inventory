import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { User } from '../../models';
import { ApiError } from '../../utils/ApiError';
import { signToken } from '../../utils/jwt';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', validate({ body: loginSchema }), async (req, res) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;

  const user = await User.scope('withPassword').findOne({ where: { email } });
  const ok = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
  if (!user || !ok) throw ApiError.unauthorized('Invalid email or password');

  const token = signToken({ sub: user.id, role: user.role });
  const { passwordHash: _omit, ...safeUser } = user.toJSON();

  res.json({ token, user: safeUser });
});

router.get('/me', authenticate, async (req, res) => {
  const user = await User.findByPk(req.user!.id);
  if (!user || !user.isActive) throw ApiError.unauthorized();
  res.json({ user });
});

export default router;
