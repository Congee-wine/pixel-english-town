import { Prisma } from '@prisma/client';

import { dayDifference, getShanghaiDate } from '../../lib/date.js';
import { prisma } from '../../lib/prisma.js';

type Difficulty = 'beginner' | 'intermediate' | 'advanced';

function asStringArray(value: Prisma.JsonValue): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : [];
}

function asActivityLog(value: Prisma.JsonValue): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => typeof entry[1] === 'number'));
}

function serializeProgress(progress: {
  completedArticleIds: Prisma.JsonValue;
  totalDaysLearned: number;
  totalArticlesCompleted: number;
  currentStreak: number;
  longestStreak: number;
  beginnerCount: number;
  intermediateCount: number;
  advancedCount: number;
  lastCompletedDate: string | null;
  activityLog: Prisma.JsonValue;
  badges: Prisma.JsonValue;
}) {
  return {
    completedArticleIds: asStringArray(progress.completedArticleIds),
    stats: {
      totalDaysLearned: progress.totalDaysLearned,
      totalArticlesCompleted: progress.totalArticlesCompleted,
      currentStreak: progress.currentStreak,
      longestStreak: progress.longestStreak,
      articlesByDifficulty: {
        beginner: progress.beginnerCount,
        intermediate: progress.intermediateCount,
        advanced: progress.advancedCount,
      },
      lastCompletedDate: progress.lastCompletedDate,
      activityLog: asActivityLog(progress.activityLog),
      badges: asStringArray(progress.badges),
    },
  };
}

export async function getProgress(userId: string) {
  const progress = await prisma.userProgress.upsert({
    where: { userId },
    create: { userId, completedArticleIds: [], activityLog: {}, badges: [] },
    update: {},
  });
  return serializeProgress(progress);
}

export async function completeArticle(userId: string, articleId: string, difficulty: Difficulty) {
  const learningDate = getShanghaiDate();
  return prisma.$transaction(async (tx) => {
    const [progress, article] = await Promise.all([
      tx.userProgress.findUnique({ where: { userId } }),
      tx.article.findUnique({ where: { id: articleId }, select: { id: true } }),
    ]);
    if (!progress || !article) return null;

    const existing = await tx.articleCompletion.findUnique({ where: { userId_articleId: { userId, articleId } } });
    if (existing) return 'ALREADY_COMPLETED' as const;

    const completedArticleIds = asStringArray(progress.completedArticleIds);
    const activityLog = asActivityLog(progress.activityLog);
    activityLog[learningDate] = (activityLog[learningDate] || 0) + 1;
    const newDay = progress.lastCompletedDate !== learningDate;
    const currentStreak = newDay
      ? progress.lastCompletedDate && dayDifference(progress.lastCompletedDate, learningDate) === 1
        ? progress.currentStreak + 1
        : 1
      : progress.currentStreak;

    const updated = await tx.userProgress.update({
      where: { id: progress.id },
      data: {
        completedArticleIds: [...completedArticleIds, articleId],
        totalDaysLearned: newDay ? progress.totalDaysLearned + 1 : progress.totalDaysLearned,
        totalArticlesCompleted: progress.totalArticlesCompleted + 1,
        currentStreak,
        longestStreak: Math.max(progress.longestStreak, currentStreak),
        beginnerCount: progress.beginnerCount + (difficulty === 'beginner' ? 1 : 0),
        intermediateCount: progress.intermediateCount + (difficulty === 'intermediate' ? 1 : 0),
        advancedCount: progress.advancedCount + (difficulty === 'advanced' ? 1 : 0),
        lastCompletedDate: learningDate,
        activityLog,
      },
    });
    await tx.articleCompletion.create({ data: { userId, articleId, learningDate } });
    return serializeProgress(updated);
  });
}

function normalizeFillAnswer(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
}

export async function submitAttempt(userId: string, questionId: string, answer: string) {
  const question = await prisma.articleQuestion.findFirst({ where: { id: questionId, createdByUserId: userId } });
  if (!question) return null;

  const submitted = answer.trim();
  const correct = question.type === 'multiple_choice'
    ? submitted.toUpperCase() === question.correctAnswer.toUpperCase()
    : question.type === 'true_false'
      ? submitted.toLowerCase() === question.correctAnswer.toLowerCase()
      : normalizeFillAnswer(submitted) === normalizeFillAnswer(question.correctAnswer);

  await prisma.userQuestionState.upsert({
    where: { userId_questionId: { userId, questionId } },
    create: {
      userId, questionId, attemptCount: 1, correctCount: correct ? 1 : 0, wrongCount: correct ? 0 : 1,
      lastAnswer: submitted, lastAnsweredAt: new Date(),
    },
    update: {
      attemptCount: { increment: 1 },
      ...(correct ? { correctCount: { increment: 1 } } : { wrongCount: { increment: 1 } }),
      lastAnswer: submitted, lastAnsweredAt: new Date(),
    },
  });
  return { correct, correctAnswer: question.correctAnswer, explanation: question.explanation };
}
