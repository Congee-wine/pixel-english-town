import { authenticatedApiFetch } from '@/features/auth';
import type { PublicQuizQuestion } from '@/types';

export type AiSettings = {
  provider: 'deepseek' | 'mimo';
  model: string;
  apiKeyLast4: string;
};

export type AiConfiguration = {
  provider: AiSettings['provider'];
  model: string;
  apiKey: string;
};

export type QuizGenerationJob = {
  id: string;
  articleId: string;
  status: 'pending' | 'processing' | 'ready' | 'started' | 'failed';
  error: string | null;
  questions?: PublicQuizQuestion[];
};

type ApiError = { error?: string; message?: string };

async function readJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as (T & ApiError) | null;
  if (!response.ok) throw new Error(data?.message || data?.error || 'AI 请求失败，请稍后重试。');
  return data as T;
}

export async function getAiSettings(): Promise<AiSettings | null> {
  return (await readJson<{ settings: AiSettings | null }>(await authenticatedApiFetch('/ai/settings'))).settings;
}

export async function saveAiSettings(configuration: AiConfiguration): Promise<AiSettings | null> {
  return (await readJson<{ settings: AiSettings | null }>(await authenticatedApiFetch('/ai/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ configuration }),
  }))).settings;
}

export async function testAiConnection(configuration: AiConfiguration): Promise<void> {
  await readJson<{ ok: boolean }>(await authenticatedApiFetch('/ai/test', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ configuration }),
  }));
}

export async function getLatestQuizGenerationJob(articleId: string): Promise<{ id: string; status: QuizGenerationJob['status'] } | null> {
  return (await readJson<{ job: { id: string; status: QuizGenerationJob['status'] } | null }>(
    await authenticatedApiFetch(`/quiz/generate?articleId=${encodeURIComponent(articleId)}`),
  )).job;
}

export async function createQuizGenerationJob(articleId: string): Promise<{ id: string; status: QuizGenerationJob['status'] }> {
  return (await readJson<{ job: { id: string; status: QuizGenerationJob['status'] } }>(
    await authenticatedApiFetch('/quiz/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ articleId }) }),
  )).job;
}

export async function getQuizGenerationJob(jobId: string): Promise<QuizGenerationJob> {
  return (await readJson<{ job: QuizGenerationJob }>(
    await authenticatedApiFetch(`/quiz/generate/${encodeURIComponent(jobId)}`),
  )).job;
}

export async function startQuizGenerationJob(jobId: string): Promise<PublicQuizQuestion[]> {
  return (await readJson<{ questions: PublicQuizQuestion[] }>(
    await authenticatedApiFetch(`/quiz/generate/${encodeURIComponent(jobId)}/start`, { method: 'POST' }),
  )).questions;
}
