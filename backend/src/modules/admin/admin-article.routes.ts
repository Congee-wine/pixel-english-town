import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../../lib/prisma.js';
import { getOssAudioKey } from '../../lib/oss.js';
import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAdmin } from '../../middleware/auth.js';

const idSchema = z.string().trim().min(1).max(191);
const contentBlockSchema = z.object({ en: z.string().trim().min(1), zh: z.string().trim().min(1) });
const articleFields = {
  date: z.string().trim().min(1).max(32).optional(),
  titleEn: z.string().trim().min(1),
  titleZh: z.string().trim().min(1),
  summaryEn: z.string().trim().min(1),
  summaryZh: z.string().trim().min(1),
  content: z.array(contentBlockSchema).min(1),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  durationSeconds: z.number().int().positive(),
  audioUrl: z.string().trim().refine((value) => value.startsWith('oss://') ? Boolean(getOssAudioKey(value)) : URL.canParse(value), '音频地址无效。').nullable().optional(),
};
const createSchema = z.object(articleFields);
const updateSchema = z
  .object({
    date: articleFields.date,
    titleEn: articleFields.titleEn.optional(),
    titleZh: articleFields.titleZh.optional(),
    summaryEn: articleFields.summaryEn.optional(),
    summaryZh: articleFields.summaryZh.optional(),
    content: articleFields.content.optional(),
    difficulty: articleFields.difficulty.optional(),
    durationSeconds: articleFields.durationSeconds.optional(),
    audioUrl: articleFields.audioUrl,
  })
  .refine((value) => Object.keys(value).length > 0, '至少提供一个待更新字段。');

export const adminArticleRouter = Router();
adminArticleRouter.use(requireAdmin);

adminArticleRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const articles = await prisma.article.findMany({ orderBy: { createdAt: 'desc' } });
    return res.json(articles);
  }),
);

adminArticleRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = createSchema.parse(req.body);
    const article = await prisma.$transaction(async (transaction) => {
      // 兼容迁移前已存在的 art-xxx 数据：先将序列校准到现有最大编号，避免重复主键。
      const existingArticles = await transaction.article.findMany({
        where: { id: { startsWith: 'art-' } },
        select: { id: true },
      });
      const highestExistingNumber = existingArticles.reduce((highest, existingArticle) => {
        const value = Number.parseInt(existingArticle.id.slice(4), 10);
        return Number.isSafeInteger(value) ? Math.max(highest, value) : highest;
      }, 0);
      await transaction.$executeRaw(
        Prisma.sql`UPDATE article_id_sequences SET currentValue = GREATEST(currentValue, ${highestExistingNumber}) WHERE name = 'article'`,
      );
      await transaction.$executeRaw(
        Prisma.sql`UPDATE article_id_sequences SET currentValue = currentValue + 1 WHERE name = 'article'`,
      );
      const [sequence] = await transaction.$queryRaw<Array<{ currentValue: number }>>(
        Prisma.sql`SELECT currentValue FROM article_id_sequences WHERE name = 'article' FOR UPDATE`,
      );
      if (!sequence) throw new Error('文章编号序列未初始化。');
      const id = `art-${String(sequence.currentValue).padStart(3, '0')}`;
      return transaction.article.create({
        data: {
          id,
          date: input.date || new Date().toISOString().slice(0, 10),
          titleEn: input.titleEn,
          titleZh: input.titleZh,
          summaryEn: input.summaryEn,
          summaryZh: input.summaryZh,
          content: input.content as Prisma.InputJsonValue,
          difficulty: input.difficulty,
          durationSeconds: input.durationSeconds,
          audioUrl: input.audioUrl || null,
        },
      });
    });
    return res.status(201).json(article);
  }),
);

adminArticleRouter.get(
  '/:articleId',
  asyncHandler(async (req, res) => {
    const article = await prisma.article.findUnique({ where: { id: idSchema.parse(req.params.articleId) } });
    if (!article) return res.status(404).json({ error: 'NOT_FOUND', message: '文章不存在。' });
    return res.json(article);
  }),
);

adminArticleRouter.put(
  '/:articleId',
  asyncHandler(async (req, res) => {
    const id = idSchema.parse(req.params.articleId);
    const input = updateSchema.parse(req.body);
    const exists = await prisma.article.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return res.status(404).json({ error: 'NOT_FOUND', message: '文章不存在。' });
    const article = await prisma.article.update({
      where: { id },
      data: { ...input, content: input.content as Prisma.InputJsonValue | undefined },
    });
    return res.json(article);
  }),
);

adminArticleRouter.delete(
  '/:articleId',
  asyncHandler(async (req, res) => {
    const id = idSchema.parse(req.params.articleId);
    const exists = await prisma.article.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return res.status(404).json({ error: 'NOT_FOUND', message: '文章不存在。' });
    await prisma.article.delete({ where: { id } });
    return res.json({ message: '文章删除成功', id });
  }),
);
