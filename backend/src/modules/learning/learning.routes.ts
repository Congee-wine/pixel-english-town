import { Router } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAuth } from '../../middleware/auth.js';
import { completeArticle, getProgress } from './learning.service.js';

const idSchema = z.string().trim().min(1).max(191);
// 兼容旧文章数据中 "Intermediate" / "Beginner" 等首字母大写写法。
const completionSchema = z.object({
  difficulty: z.string().trim().toLowerCase().pipe(z.enum(['beginner', 'intermediate', 'advanced'])),
});

export const learningRouter = Router();
learningRouter.use(requireAuth);

learningRouter.get('/progress', asyncHandler(async (req, res) => {
  res.json(await getProgress(req.auth!.sub));
}));

learningRouter.post('/articles/:articleId/complete', asyncHandler(async (req, res) => {
  const articleId = idSchema.parse(req.params.articleId);
  const { difficulty } = completionSchema.parse(req.body);
  const result = await completeArticle(req.auth!.sub, articleId, difficulty);
  if (result === null) return res.status(404).json({ success: false, message: '文章或学习进度不存在。', data: null });
  if (result === 'ALREADY_COMPLETED') return res.status(409).json({ success: false, message: '该文章已经完成。', data: null });
  return res.status(201).json({ success: true, message: '学习完成。', data: { progress: result.progress, newBadges: result.newBadges } });
}));
