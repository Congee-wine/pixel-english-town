import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';

import { env } from '../../config/env.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { createEnterPlazaActivity } from './plaza.service.js';

const requestSchema = z.object({ userId: z.string().trim().min(1).max(191) });

function hasInternalAccess(value: string | undefined): boolean {
  if (!value?.startsWith('Bearer ')) return false;
  const received = Buffer.from(value.slice('Bearer '.length));
  const expected = Buffer.from(env.plazaInternalSecret);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export const plazaInternalRouter = Router();
plazaInternalRouter.post('/enter', asyncHandler(async (req, res) => {
  if (!hasInternalAccess(req.header('authorization'))) return res.status(401).json({ success: false, message: '内部服务认证失败。', data: null });
  const result = await createEnterPlazaActivity(requestSchema.parse(req.body).userId);
  if (!result) return res.status(404).json({ success: false, message: '用户不存在。', data: null });
  return res.json({ success: true, message: result.created ? '进入广场动态已创建。' : '进入动态仍在冷却中。', data: result });
}));
