import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { completeArticle, getProgress, submitAttempt } from './learning.service.js';

const idSchema = z.string().min(1).max(191);
// 兼容旧文章数据中的 "Intermediate" / "Beginner" 等首字母大写写法，
// 进入业务层前统一转换为小写，避免迁移后客户端参数校验失败。
const completionSchema = z.object({
  difficulty: z.string().trim().toLowerCase().pipe(z.enum(['beginner', 'intermediate', 'advanced'])),
});
const attemptSchema = z.object({ answer: z.string().trim().min(1).max(10_000) });

export const learningRouter = Router();
learningRouter.use(requireAuth);

learningRouter.get('/progress', asyncHandler(async (req, res) => res.json(await getProgress(req.auth!.sub))));

learningRouter.post('/articles/:articleId/complete', asyncHandler(async (req, res) => {
  const articleId = idSchema.parse(req.params.articleId);
  const { difficulty } = completionSchema.parse(req.body) as { difficulty: 'beginner' | 'intermediate' | 'advanced' };
  const result = await completeArticle(req.auth!.sub, articleId, difficulty);
  if (result === null) return res.status(404).json({ success: false, message: '文章或学习进度不存在', data: null });
  if (result === 'ALREADY_COMPLETED') return res.status(409).json({ success: false, message: '该文章已经完成', data: null });
  return res.status(201).json({ success: true, message: '学习完成', data: { progress: result.progress, newBadges: result.newBadges } });
}));

learningRouter.post('/questions/:questionId/attempt', asyncHandler(async (req, res) => {
  const questionId = idSchema.parse(req.params.questionId);
  const { answer } = attemptSchema.parse(req.body) as { answer: string };
  const result = await submitAttempt(req.auth!.sub, questionId, answer);
  if (!result) return res.status(404).json({ error: 'NOT_FOUND', message: '题目不存在或没有访问权限' });
  return res.json(result);
}));
