import { Prisma, PlazaActivityType } from '@prisma/client';

import { dayDifference, getShanghaiDate } from '../../lib/date.js';
import { prisma } from '../../lib/prisma.js';
import { defaultBadges, earnedBadges, parseBadgeDefinitions, type BadgeStats } from '../badges/badge.service.js';
import { publishLearningEvents, serializeActivity } from '../plaza/plaza.events.js';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

function asStringArray(value: Prisma.JsonValue): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : [];
}

function asActivityLog(value: Prisma.JsonValue): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => typeof entry[1] === 'number'));
}

function serializeProgress(progress: {
  completedArticleIds: Prisma.JsonValue; totalDaysLearned: number; totalArticlesCompleted: number; currentStreak: number; longestStreak: number;
  beginnerCount: number; intermediateCount: number; advancedCount: number; lastCompletedDate: string | null; activityLog: Prisma.JsonValue; badges: Prisma.JsonValue;
}) {
  return {
    completedArticleIds: asStringArray(progress.completedArticleIds),
    stats: {
      totalDaysLearned: progress.totalDaysLearned, totalArticlesCompleted: progress.totalArticlesCompleted,
      currentStreak: progress.currentStreak, longestStreak: progress.longestStreak,
      articlesByDifficulty: { beginner: progress.beginnerCount, intermediate: progress.intermediateCount, advanced: progress.advancedCount },
      lastCompletedDate: progress.lastCompletedDate, activityLog: asActivityLog(progress.activityLog), badges: asStringArray(progress.badges),
    },
  };
}

export async function getProgress(userId: string) {
  const progress = await prisma.userProgress.upsert({ where: { userId }, create: { userId, completedArticleIds: [], activityLog: {}, badges: [] }, update: {} });
  return serializeProgress(progress);
}

export async function completeArticle(userId: string, articleId: string, difficulty: Difficulty) {
  const learningDate = getShanghaiDate();
  const result = await prisma.$transaction(async (tx) => {
    const [progress, article, badgeConfig] = await Promise.all([
      tx.userProgress.findUnique({ where: { userId } }),
      tx.article.findUnique({ where: { id: articleId }, select: { id: true, titleZh: true } }),
      tx.badgeConfig.findUnique({ where: { id: 'default' } }),
    ]);
    if (!progress || !article) return null;
    if (await tx.articleCompletion.findUnique({ where: { userId_articleId: { userId, articleId } } })) return 'ALREADY_COMPLETED' as const;

    const completedArticleIds = asStringArray(progress.completedArticleIds);
    const badgeIds = asStringArray(progress.badges);
    const activityLog = asActivityLog(progress.activityLog);
    activityLog[learningDate] = (activityLog[learningDate] || 0) + 1;
    const isNewDay = progress.lastCompletedDate !== learningDate;
    const currentStreak = isNewDay && progress.lastCompletedDate && dayDifference(progress.lastCompletedDate, learningDate) === 1 ? progress.currentStreak + 1 : isNewDay ? 1 : progress.currentStreak;
    const stats: BadgeStats = {
      totalArticlesCompleted: progress.totalArticlesCompleted + 1, currentStreak,
      beginnerCount: progress.beginnerCount + (difficulty === 'beginner' ? 1 : 0),
      intermediateCount: progress.intermediateCount + (difficulty === 'intermediate' ? 1 : 0),
      advancedCount: progress.advancedCount + (difficulty === 'advanced' ? 1 : 0),
    };
    const newlyEarned = earnedBadges(parseBadgeDefinitions(badgeConfig?.badges ?? null) || defaultBadges, badgeIds, stats);
    const nextBadgeIds = [...badgeIds, ...newlyEarned.map((badge) => badge.id)];

    await tx.articleCompletion.create({ data: { userId, articleId, learningDate } });
    const updated = await tx.userProgress.update({
      where: { id: progress.id },
      data: {
        completedArticleIds: [...completedArticleIds, articleId], totalDaysLearned: isNewDay ? progress.totalDaysLearned + 1 : progress.totalDaysLearned,
        totalArticlesCompleted: stats.totalArticlesCompleted, currentStreak, longestStreak: Math.max(progress.longestStreak, currentStreak),
        beginnerCount: stats.beginnerCount, intermediateCount: stats.intermediateCount, advancedCount: stats.advancedCount,
        lastCompletedDate: learningDate, activityLog, badges: nextBadgeIds,
      },
    });
    const articleActivity = await tx.plazaActivity.create({
      data: { userId, type: PlazaActivityType.ARTICLE_COMPLETED, content: `完成了《${article.titleZh}》`, metadata: { articleId: article.id, articleTitle: article.titleZh } },
      include: { user: { select: { id: true, name: true } } },
    });
    const badgeActivities = await Promise.all(newlyEarned.map((badge) => tx.plazaActivity.create({
      data: { userId, type: PlazaActivityType.BADGE_EARNED, content: `获得了徽章《${badge.name}》`, metadata: { badgeCode: badge.id, badgeName: badge.name } },
      include: { user: { select: { id: true, name: true } } },
    })));
    return { progress: serializeProgress(updated), newBadges: newlyEarned.map((badge) => badge.name), activities: [articleActivity, ...badgeActivities] };
  });

  if (result && result !== 'ALREADY_COMPLETED') {
    await publishLearningEvents(learningDate, result.activities).catch((error: unknown) => console.error('[learning] publish plaza events failed:', error));
    return { progress: result.progress, newBadges: result.newBadges, activities: result.activities.map(serializeActivity) };
  }
  return result;
}

function normalizeFillAnswer(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
}

export async function submitAttempt(userId: string, questionId: string, answer: string) {
  const question = await prisma.articleQuestion.findFirst({ where: { id: questionId, createdByUserId: userId } });
  if (!question) return null;
  const submitted = answer.trim();
  const correct = question.type === 'multiple_choice' ? submitted.toUpperCase() === question.correctAnswer.toUpperCase() : question.type === 'true_false' ? submitted.toLowerCase() === question.correctAnswer.toLowerCase() : normalizeFillAnswer(submitted) === normalizeFillAnswer(question.correctAnswer);
  await prisma.userQuestionState.upsert({
    where: { userId_questionId: { userId, questionId } },
    create: { userId, questionId, attemptCount: 1, correctCount: correct ? 1 : 0, wrongCount: correct ? 0 : 1, lastAnswer: submitted, lastAnsweredAt: new Date() },
    update: { attemptCount: { increment: 1 }, ...(correct ? { correctCount: { increment: 1 } } : { wrongCount: { increment: 1 } }), lastAnswer: submitted, lastAnsweredAt: new Date() },
  });
  return { correct, correctAnswer: question.correctAnswer, explanation: question.explanation };
}
