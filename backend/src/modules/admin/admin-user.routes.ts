import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../../lib/prisma.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAdmin } from '../../middleware/auth.js';

const idSchema = z.string().trim().min(1).max(191);
const userSelect = { id: true, email: true, name: true, role: true, createdAt: true, updatedAt: true } as const;

export const adminUserRouter = Router();
adminUserRouter.use(requireAdmin);

adminUserRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({ select: userSelect, orderBy: { createdAt: 'desc' } });
    return res.json(users);
  }),
);

adminUserRouter.get(
  '/:userId',
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: idSchema.parse(req.params.userId) },
      select: { ...userSelect, progress: true },
    });
    if (!user) return res.status(404).json({ error: 'NOT_FOUND', message: '用户不存在。' });
    return res.json(user);
  }),
);

adminUserRouter.put(
  '/:userId/role',
  asyncHandler(async (req, res) => {
    const id = idSchema.parse(req.params.userId);
    const { role } = z.object({ role: z.enum(['user', 'admin']) }).parse(req.body);
    const exists = await prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return res.status(404).json({ error: 'NOT_FOUND', message: '用户不存在。' });
    const user = await prisma.user.update({ where: { id }, data: { role }, select: userSelect });
    return res.json(user);
  }),
);

adminUserRouter.delete(
  '/:userId',
  asyncHandler(async (req, res) => {
    const id = idSchema.parse(req.params.userId);
    if (req.auth!.sub === id)
      return res.status(400).json({ error: 'CANNOT_DELETE_SELF', message: '不能删除自己的账户。' });
    const exists = await prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return res.status(404).json({ error: 'NOT_FOUND', message: '用户不存在。' });
    await prisma.user.delete({ where: { id } });
    return res.json({ message: '用户删除成功', id });
  }),
);
