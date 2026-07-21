import { UserProgress, Article } from '../types';
import { getAuthToken } from '@/features/auth';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

function authenticatedHeaders(): HeadersInit {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// API Service to replace LocalStorage
// Note: In a real app you might use SWR or React Query

export const getArticles = async (): Promise<Article[]> => {
  try {
    const res = await fetch(`${apiBaseUrl}/articles`);
    if (!res.ok) throw new Error('Failed to fetch articles');
    return res.json();
  } catch (e) {
    console.error(e);
    return [];
  }
};

export const getProgress = async (): Promise<UserProgress | null> => {
  try {
    const res = await fetch(`${apiBaseUrl}/learning/progress`, { headers: authenticatedHeaders() });
    if (!res.ok) throw new Error('Failed to fetch progress');
    return res.json();
  } catch (e) {
    console.error(e);
    return null;
  }
};

type CompleteArticleResponse = {
  success: boolean;
  message: string;
  data: {
    progress: UserProgress;
    newBadges: string[];
  } | null;
};

export const markArticleComplete = async (
  article: Article,
): Promise<{ progress: UserProgress | null; newBadges: string[] }> => {
  try {
    const res = await fetch(`${apiBaseUrl}/learning/articles/${article.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authenticatedHeaders() },
      body: JSON.stringify({
        difficulty: article.difficulty,
      }),
    });

    if (!res.ok) throw new Error('Failed to update');
    const result = (await res.json()) as CompleteArticleResponse;
    return {
      progress: result.data?.progress ?? null,
      newBadges: result.data?.newBadges ?? [],
    };
  } catch (e) {
    console.error(e);
    return { progress: null, newBadges: [] };
  }
};

// Deprecated: No-op for saveProgress as we save to server immediately
export const saveProgress = (progress: UserProgress) => {
  // console.log('Progress saved to server via API');
};
