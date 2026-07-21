import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { env } from './config/env.js';
import { errorHandler } from './middleware/error.js';
import { articleRouter } from './modules/articles/article.routes.js';
import { adminArticleRouter } from './modules/admin/admin-article.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { aiRouter } from './modules/ai/ai.routes.js';
import { quizRouter } from './modules/ai/quiz.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { badgeRouter } from './modules/badges/badge.routes.js';
import { learningRouter } from './modules/learning/learning.routes.js';
import { questionRouter } from './modules/questions/question.routes.js';
import { plazaRouter } from './modules/plaza/plaza.routes.js';
import { plazaInternalRouter } from './modules/plaza/plaza.internal.routes.js';
import { speakingRouter } from './modules/speaking/speaking.routes.js';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/admin/articles', adminArticleRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/badges', badgeRouter);
app.use('/api/v1/ai', aiRouter);
app.use('/api/v1/quiz', quizRouter);
app.use('/api/v1/articles', articleRouter);
app.use('/api/v1/learning', learningRouter);
app.use('/api/v1/questions', questionRouter);
app.use('/api/v1/speaking', speakingRouter);
app.use('/api/v1/plaza', plazaRouter);
app.use('/api/v1/internal/plaza', plazaInternalRouter);
app.use(errorHandler);
