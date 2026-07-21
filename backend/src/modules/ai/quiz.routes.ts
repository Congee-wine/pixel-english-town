import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../../lib/prisma.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAuth } from '../../middleware/auth.js';
import { takeAiRequestSlot } from './rate-limit.js';
import { startQuizGenerationJob } from './quiz.service.js';

const idSchema = z.string().trim().min(1).max(191);

const jobResponse = (job: { id: string; articleId: string; status: string; error: string | null; questions: Array<{ id: string; type: string; stem: string; options: unknown }> }) => ({
  id: job.id,
  articleId: job.articleId,
  status: job.status,
  error: job.error,
  questions: job.status === 'ready' ? job.questions.map((question) => ({ id: question.id, type: question.type, question: question.stem, options: question.options })) : undefined,
});

export const quizRouter = Router();
quizRouter.use(requireAuth);

quizRouter.get('/generate', asyncHandler(async (req, res) => {
  const articleId = idSchema.parse(req.query.articleId);
  const job = await prisma.quizGenerationJob.findFirst({ where: { userId: req.auth!.sub, articleId, status: { in: ['pending', 'processing', 'ready'] } }, orderBy: { createdAt: 'desc' } });
  if (job && ['pending', 'processing'].includes(job.status)) startQuizGenerationJob(job.id);
  return res.json({ job: job ? { id: job.id, status: job.status } : null });
}));

quizRouter.post('/generate', asyncHandler(async (req, res) => {
  const rateLimit = takeAiRequestSlot(req.auth!.sub, 'generate');
  if (!rateLimit.allowed) return res.status(429).json({ error: `请求过于频繁，请在 ${rateLimit.retryAfterSeconds} 秒后重试。` });
  const articleId = idSchema.parse(req.body?.articleId);
  const article = await prisma.article.findUnique({ where: { id: articleId }, select: { id: true } });
  if (!article) return res.status(404).json({ error: 'NOT_FOUND', message: '文章不存在。' });

  const existingJob = await prisma.quizGenerationJob.findFirst({ where: { userId: req.auth!.sub, articleId, status: { in: ['pending', 'processing'] } }, orderBy: { createdAt: 'desc' } });
  if (existingJob) {
    startQuizGenerationJob(existingJob.id);
    return res.json({ job: { id: existingJob.id, status: existingJob.status } });
  }

  const job = await prisma.quizGenerationJob.create({ data: { userId: req.auth!.sub, articleId } });
  startQuizGenerationJob(job.id);
  return res.status(202).json({ job: { id: job.id, status: job.status } });
}));

quizRouter.get('/generate/:jobId', asyncHandler(async (req, res) => {
  const job = await prisma.quizGenerationJob.findFirst({ where: { id: idSchema.parse(req.params.jobId), userId: req.auth!.sub }, include: { questions: { orderBy: { createdAt: 'asc' } } } });
  if (!job) return res.status(404).json({ error: 'NOT_FOUND', message: '出题任务不存在。' });
  if (['pending', 'processing'].includes(job.status)) startQuizGenerationJob(job.id);
  return res.json({ job: jobResponse(job) });
}));

quizRouter.post('/generate/:jobId/start', asyncHandler(async (req, res) => {
  const job = await prisma.quizGenerationJob.findFirst({ where: { id: idSchema.parse(req.params.jobId), userId: req.auth!.sub, status: 'ready' }, include: { questions: { orderBy: { createdAt: 'asc' } } } });
  if (!job) return res.status(409).json({ error: 'NOT_READY', message: '题目尚未准备好或已经开始答题。' });
  await prisma.quizGenerationJob.update({ where: { id: job.id }, data: { status: 'started' } });
  return res.json({ questions: job.questions.map((question) => ({ id: question.id, type: question.type, question: question.stem, options: question.options })) });
}));
