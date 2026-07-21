import { Router } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../../middleware/async-handler.js';
import { requireAuth } from '../../middleware/auth.js';
import {
  createWrongQuestionPractice,
  getLearningAnalysis,
  listBookmarks,
  setBookmark,
  submitAttempt,
} from './question.service.js';

const idSchema = z.string().trim().min(1).max(191);
const answerSchema = z.object({ answer: z.string().trim().min(1).max(10_000) });
const bookmarkQuerySchema = z.object({
  category: z.enum(['all', 'always_correct', 'wrong']).default('all'),
  type: z.enum(['all', 'multiple_choice', 'true_false', 'fill_blank']).default('all'),
  wrongCount: z.enum(['all', '1', '2', '3']).default('all'),
});

export const questionRouter = Router();
questionRouter.use(requireAuth);

questionRouter.post(
  '/:questionId/attempt',
  asyncHandler(async (req, res) => {
    const result = await submitAttempt(
      req.auth!.sub,
      idSchema.parse(req.params.questionId),
      answerSchema.parse(req.body).answer,
    );
    return result
      ? res.json(result)
      : res.status(404).json({ error: 'NOT_FOUND', message: '题目不存在或没有访问权限。' });
  }),
);
questionRouter.post(
  '/:questionId/bookmark',
  asyncHandler(async (req, res) => {
    const result = await setBookmark(req.auth!.sub, idSchema.parse(req.params.questionId), true);
    return result
      ? res.json(result)
      : res.status(404).json({ error: 'NOT_FOUND', message: '题目不存在或没有访问权限。' });
  }),
);
questionRouter.delete(
  '/:questionId/bookmark',
  asyncHandler(async (req, res) => {
    const result = await setBookmark(req.auth!.sub, idSchema.parse(req.params.questionId), false);
    return result
      ? res.json(result)
      : res.status(404).json({ error: 'NOT_FOUND', message: '题目不存在或没有访问权限。' });
  }),
);
questionRouter.get(
  '/articles/:articleId/bookmarks',
  asyncHandler(async (req, res) => {
    const filters = bookmarkQuerySchema.parse(req.query) as {
      category: 'all' | 'always_correct' | 'wrong';
      type: 'all' | 'multiple_choice' | 'true_false' | 'fill_blank';
      wrongCount: 'all' | '1' | '2' | '3';
    };
    return res.json({ questions: await listBookmarks(req.auth!.sub, idSchema.parse(req.params.articleId), filters) });
  }),
);
questionRouter.get(
  '/articles/:articleId/learning-analysis',
  asyncHandler(async (req, res) =>
    res.json(await getLearningAnalysis(req.auth!.sub, idSchema.parse(req.params.articleId))),
  ),
);
questionRouter.post(
  '/articles/:articleId/wrong-question-practice',
  asyncHandler(async (req, res) => {
    const result = await createWrongQuestionPractice(req.auth!.sub, idSchema.parse(req.params.articleId));
    return result
      ? res.json(result)
      : res.status(422).json({ error: 'NO_WRONG_QUESTIONS', message: '当前文章没有可练习的收藏错题。' });
  }),
);
