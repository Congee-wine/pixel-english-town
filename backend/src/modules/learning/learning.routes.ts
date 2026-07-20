import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { completeArticle, getProgress, submitAttempt } from './learning.service.js';

const idSchema = z.string().min(1).max(191);
const completionSchema = z.object({ difficulty: z.enum(['beginner', 'intermediate', 'advanced']) });
const attemptSchema = z.object({ answer: z.string().trim().min(1).max(10_000) });

export const learningRouter = Router();
learningRouter.use(requireAuth);

learningRouter.get('/progress', asyncHandler(async (req, res) => res.json(await getProgress(req.auth!.sub))));

learningRouter.post('/articles/:articleId/complete', asyncHandler(async (req, res) => {
  const articleId = idSchema.parse(req.params.articleId);
  const { difficulty } = completionSchema.parse(req.body);
  const result = await completeArticle(req.auth!.sub, articleId, difficulty);
  if (result === null) return res.status(404).json({ error: 'NOT_FOUND', message: '文章或学习进度不存在。' });
  if (result === 'ALREADY_COMPLETED') return res.status(409).json({ error: 'ALREADY_COMPLETED', message: '该文章已经完成。' });
  return res.status(201).json({ progress: result });
}));

learningRouter.post('/questions/:questionId/attempt', asyncHandler(async (req, res) => {
  const questionId = idSchema.parse(req.params.questionId);
  const { answer } = attemptSchema.parse(req.body);
  const result = await submitAttempt(req.auth!.sub, questionId, answer);
  if (!result) return res.status(404).json({ error: 'NOT_FOUND', message: '题目不存在或没有访问权限。' });
  return res.json(result);
}));
