import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { getCurrentUser, login, register } from './auth.service.js';

const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(72),
  name: z.string().trim().min(1).max(50).optional(),
});
const loginSchema = registerSchema.pick({ email: true, password: true });

export const authRouter = Router();

authRouter.post('/register', asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body) as { email: string; password: string; name?: string };
  const result = await register(input);
  if (!result) return res.status(409).json({ error: 'EMAIL_EXISTS', message: '该邮箱已注册。' });
  return res.status(201).json(result);
}));

authRouter.post('/login', asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body) as { email: string; password: string };
  const result = await login(input);
  if (!result) return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: '邮箱或密码不正确。' });
  return res.json(result);
}));

authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await getCurrentUser(req.auth!.sub);
  if (!user) return res.status(401).json({ error: 'UNAUTHORIZED', message: '用户不存在。' });
  return res.json({ user });
}));
