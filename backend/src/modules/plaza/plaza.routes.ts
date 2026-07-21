import { Router } from 'express';

import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAuth } from '../../middleware/auth.js';
import { getPlazaSnapshot } from './plaza.service.js';

export const plazaRouter = Router();
plazaRouter.use(requireAuth);
plazaRouter.get('/snapshot', asyncHandler(async (_req, res) => {
  res.json({ success: true, message: '获取广场快照成功。', data: await getPlazaSnapshot() });
}));
