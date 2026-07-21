import { authenticatedApiFetch } from '@/features/auth';
import type { PublicQuizQuestion, QuizQuestionType } from '@/types';

export type QuestionBookmarkFilters = {
  category: 'all' | 'always_correct' | 'wrong';
  type: 'all' | QuizQuestionType;
  wrongCount: 'all' | '1' | '2' | '3';
};

export type BookmarkQuestion = PublicQuizQuestion & {
  knowledgePoints: string[];
  stats: { attemptCount: number; correctCount: number; wrongCount: number; lastAnsweredAt: string | null };
};

type ApiError = { error?: string; message?: string };

async function readJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as (T & ApiError) | null;
  if (!response.ok) throw new Error(data?.message || data?.error || '请求失败，请稍后重试。');
  return data as T;
}

export async function submitQuestionAnswer(questionId: string, answer: string) {
  return readJson<{ correct: boolean; correctAnswer: string; explanation: string }>(
    await authenticatedApiFetch(`/questions/${questionId}/attempt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer }),
    }),
  );
}

export async function updateQuestionBookmark(questionId: string, isBookmarked: boolean) {
  return readJson<{ isBookmarked: boolean }>(
    await authenticatedApiFetch(`/questions/${questionId}/bookmark`, {
      method: isBookmarked ? 'POST' : 'DELETE',
    }),
  );
}

export async function getQuestionBookmarks(articleId: string, filters: QuestionBookmarkFilters, signal?: AbortSignal) {
  const query = new URLSearchParams(filters);
  return readJson<{ questions: BookmarkQuestion[] }>(
    await authenticatedApiFetch(`/questions/articles/${articleId}/bookmarks?${query}`, { signal }),
  );
}

export type QuestionPerformance = {
  key: string;
  bookmarkedCount: number;
  attemptedQuestionCount: number;
  attemptCount: number;
  correctCount: number;
  wrongCount: number;
  accuracy: number | null;
};
export type QuestionLearningAnalysis = {
  overview: Omit<QuestionPerformance, 'key'>;
  typePerformance: QuestionPerformance[];
  knowledgePointPerformance: QuestionPerformance[];
  weakPoints: QuestionPerformance[];
};

export async function getQuestionLearningAnalysis(articleId: string) {
  return readJson<QuestionLearningAnalysis>(
    await authenticatedApiFetch(`/questions/articles/${articleId}/learning-analysis`),
  );
}

export async function createWrongQuestionPractice(articleId: string) {
  return readJson<{ availableCount: number; questions: PublicQuizQuestion[] }>(
    await authenticatedApiFetch(`/questions/articles/${articleId}/wrong-question-practice`, { method: 'POST' }),
  );
}
