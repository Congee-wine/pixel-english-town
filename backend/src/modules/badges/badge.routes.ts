import { Router } from 'express';

import { prisma } from '../../lib/prisma.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAuth } from '../../middleware/auth.js';
import { defaultBadges, parseBadgeDefinitions } from './badge.service.js';

export const badgeRouter = Router();
badgeRouter.use(requireAuth);

badgeRouter.get('/', asyncHandler(async (_req, res) => {
  const config = await prisma.badgeConfig.findUnique({ where: { id: 'default' } });
  return res.json({
    success: true,
    message: '获取徽章配置成功',
    data: parseBadgeDefinitions(config?.badges ?? null) || defaultBadges,
  });
}));
