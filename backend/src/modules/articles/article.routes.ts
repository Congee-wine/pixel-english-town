import { Router } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../../middleware/async-handler.js';
import { getArticleById, listArticles } from './article.service.js';

const articleIdSchema = z.string().trim().min(1).max(191);

export const articleRouter = Router();

// 文章内容是公开学习资源；登录态只在完成学习、答题等写操作中要求。
articleRouter.get('/', asyncHandler(async (_req, res) => {
  res.json(await listArticles());
}));

articleRouter.get('/:articleId', asyncHandler(async (req, res) => {
  const article = await getArticleById(articleIdSchema.parse(req.params.articleId));
  if (!article) return res.status(404).json({ error: 'NOT_FOUND', message: '文章不存在。' });
  return res.json(article);
}));
