import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../../lib/prisma.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAdmin } from '../../middleware/auth.js';
import { defaultBadges, parseBadgeDefinitions } from '../badges/badge.service.js';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

adminRouter.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const [totalUsers, totalArticles, totalAdmins, recentUsers] = await Promise.all([
      prisma.user.count(),
      prisma.article.count(),
      prisma.user.count({ where: { role: 'admin' } }),
      prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
    ]);
    return res.json({ totalUsers, totalArticles, totalAdmins, recentUsers });
  }),
);

adminRouter.get(
  '/badges',
  asyncHandler(async (_req, res) => {
    const config = await prisma.badgeConfig.findUnique({ where: { id: 'default' } });
    return res.json({
      success: true,
      message: '获取徽章配置成功',
      data: parseBadgeDefinitions(config?.badges ?? null) || defaultBadges,
    });
  }),
);

adminRouter.put(
  '/badges',
  asyncHandler(async (req, res) => {
    const body = z.object({ badges: z.unknown() }).parse(req.body);
    const badges = parseBadgeDefinitions(body.badges as Prisma.JsonValue);
    if (!badges) return res.status(400).json({ success: false, message: '徽章 JSON 格式或规则无效', data: null });
    const config = await prisma.badgeConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default', badges: badges as unknown as Prisma.InputJsonValue },
      update: { badges: badges as unknown as Prisma.InputJsonValue },
    });
    return res.json({
      success: true,
      message: '徽章配置已保存',
      data: parseBadgeDefinitions(config.badges) || defaultBadges,
    });
  }),
);
