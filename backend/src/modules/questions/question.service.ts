import { Prisma } from '@prisma/client';

import { prisma } from '../../lib/prisma.js';

export type QuestionType = 'multiple_choice' | 'true_false' | 'fill_blank';
export type BookmarkCategory = 'all' | 'always_correct' | 'wrong';
export type WrongCount = 'all' | '1' | '2' | '3';

function normalizeFillAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim();
}

function asStringArray(value: Prisma.JsonValue): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : [];
}

function serializeQuestion(question: { id: string; type: string; stem: string; options: Prisma.JsonValue | null }) {
  return {
    id: question.id,
    type: question.type,
    question: question.stem,
    options: asStringArray(question.options ?? []),
  };
}

async function findOwnedQuestion(questionId: string, userId: string) {
  return prisma.articleQuestion.findFirst({ where: { id: questionId, createdByUserId: userId } });
}

export async function submitAttempt(userId: string, questionId: string, answer: string) {
  const question = await findOwnedQuestion(questionId, userId);
  if (!question) return null;
  const submitted = answer.trim();
  const correct =
    question.type === 'multiple_choice'
      ? submitted.toUpperCase() === question.correctAnswer.toUpperCase()
      : question.type === 'true_false'
        ? submitted.toLowerCase() === question.correctAnswer.toLowerCase()
        : normalizeFillAnswer(submitted) === normalizeFillAnswer(question.correctAnswer);
  await prisma.userQuestionState.upsert({
    where: { userId_questionId: { userId, questionId } },
    create: {
      userId,
      questionId,
      attemptCount: 1,
      correctCount: correct ? 1 : 0,
      wrongCount: correct ? 0 : 1,
      lastAnswer: submitted,
      lastAnsweredAt: new Date(),
    },
    update: {
      attemptCount: { increment: 1 },
      ...(correct ? { correctCount: { increment: 1 } } : { wrongCount: { increment: 1 } }),
      lastAnswer: submitted,
      lastAnsweredAt: new Date(),
    },
  });
  return { correct, correctAnswer: question.correctAnswer, explanation: question.explanation };
}

export async function setBookmark(userId: string, questionId: string, isBookmarked: boolean) {
  const question = await findOwnedQuestion(questionId, userId);
  if (!question) return null;
  if (isBookmarked) {
    await prisma.userQuestionState.upsert({
      where: { userId_questionId: { userId, questionId } },
      create: { userId, questionId, isBookmarked: true },
      update: { isBookmarked: true },
    });
  } else {
    await prisma.userQuestionState.updateMany({ where: { userId, questionId }, data: { isBookmarked: false } });
  }
  return { isBookmarked };
}

export async function listBookmarks(
  userId: string,
  articleId: string,
  filters: { category: BookmarkCategory; type: 'all' | QuestionType; wrongCount: WrongCount },
) {
  const stateWhere: Prisma.UserQuestionStateWhereInput = { userId, isBookmarked: true };
  if (filters.category === 'always_correct') Object.assign(stateWhere, { attemptCount: { gt: 0 }, wrongCount: 0 });
  if (filters.category === 'wrong')
    stateWhere.wrongCount =
      filters.wrongCount === '1'
        ? 1
        : filters.wrongCount === '2'
          ? 2
          : filters.wrongCount === '3'
            ? { gte: 3 }
            : { gt: 0 };
  const states = await prisma.userQuestionState.findMany({
    where: {
      ...stateWhere,
      question: { articleId, createdByUserId: userId, ...(filters.type === 'all' ? {} : { type: filters.type }) },
    },
    include: { question: { select: { id: true, type: true, stem: true, options: true, knowledgePoints: true } } },
    orderBy: [{ wrongCount: 'desc' }, { updatedAt: 'desc' }],
    take: 100,
  });
  return states.map((state) => ({
    ...serializeQuestion(state.question),
    knowledgePoints: asStringArray(state.question.knowledgePoints),
    stats: {
      attemptCount: state.attemptCount,
      correctCount: state.correctCount,
      wrongCount: state.wrongCount,
      lastAnsweredAt: state.lastAnsweredAt,
    },
  }));
}

type Aggregate = {
  bookmarkedCount: number;
  attemptedQuestionCount: number;
  attemptCount: number;
  correctCount: number;
  wrongCount: number;
};
const emptyAggregate = (): Aggregate => ({
  bookmarkedCount: 0,
  attemptedQuestionCount: 0,
  attemptCount: 0,
  correctCount: 0,
  wrongCount: 0,
});
const accuracy = (correctCount: number, attemptCount: number) =>
  attemptCount ? Math.round((correctCount / attemptCount) * 100) : null;

function addState(aggregate: Aggregate, state: { attemptCount: number; correctCount: number; wrongCount: number }) {
  aggregate.bookmarkedCount += 1;
  aggregate.attemptCount += state.attemptCount;
  aggregate.correctCount += state.correctCount;
  aggregate.wrongCount += state.wrongCount;
  if (state.attemptCount > 0) aggregate.attemptedQuestionCount += 1;
}

export async function getLearningAnalysis(userId: string, articleId: string) {
  const states = await prisma.userQuestionState.findMany({
    where: { userId, isBookmarked: true, question: { articleId, createdByUserId: userId } },
    include: { question: { select: { type: true, knowledgePoints: true } } },
  });
  const overview = emptyAggregate();
  const byType = new Map<string, Aggregate>();
  const byKnowledgePoint = new Map<string, Aggregate>();
  for (const state of states) {
    addState(overview, state);
    const typeAggregate = byType.get(state.question.type) ?? emptyAggregate();
    addState(typeAggregate, state);
    byType.set(state.question.type, typeAggregate);
    for (const point of asStringArray(state.question.knowledgePoints)) {
      const pointAggregate = byKnowledgePoint.get(point) ?? emptyAggregate();
      addState(pointAggregate, state);
      byKnowledgePoint.set(point, pointAggregate);
    }
  }
  const format = (key: string, aggregate: Aggregate) => ({
    key,
    ...aggregate,
    accuracy: accuracy(aggregate.correctCount, aggregate.attemptCount),
  });
  const knowledgePointPerformance = [...byKnowledgePoint.entries()]
    .map(([key, aggregate]) => format(key, aggregate))
    .sort((left, right) => right.wrongCount - left.wrongCount || (left.accuracy ?? 101) - (right.accuracy ?? 101));
  return {
    overview: { ...overview, accuracy: accuracy(overview.correctCount, overview.attemptCount) },
    typePerformance: ['multiple_choice', 'true_false', 'fill_blank'].map((type) =>
      format(type, byType.get(type) ?? emptyAggregate()),
    ),
    knowledgePointPerformance,
    weakPoints: knowledgePointPerformance
      .filter((point) => point.attemptCount >= 3 && point.wrongCount > 0)
      .slice(0, 3),
  };
}

export async function createWrongQuestionPractice(userId: string, articleId: string) {
  const states = await prisma.userQuestionState.findMany({
    where: { userId, isBookmarked: true, wrongCount: { gt: 0 }, question: { articleId, createdByUserId: userId } },
    include: { question: { select: { id: true, type: true, stem: true, options: true } } },
    take: 100,
  });
  if (!states.length) return null;
  const questions = [...states]
    .sort(() => Math.random() - 0.5)
    .slice(0, 6)
    .map(({ question }) => serializeQuestion(question));
  return { availableCount: states.length, questions };
}
