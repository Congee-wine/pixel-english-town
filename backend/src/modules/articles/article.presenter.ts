import type { Article, Prisma } from '@prisma/client';

import { getOssAudioKey, getOssSignedUrl } from '../../lib/oss.js';

type ArticleRecord = Pick<Article, 'id' | 'date' | 'titleEn' | 'titleZh' | 'summaryEn' | 'summaryZh' | 'content' | 'difficulty' | 'durationSeconds' | 'audioUrl' | 'wordTimestamps'>;

function isBilingualBlock(value: Prisma.JsonValue): value is { en: string; zh: string } {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    && typeof (value as Record<string, unknown>).en === 'string'
    && typeof (value as Record<string, unknown>).zh === 'string';
}

function asContent(value: Prisma.JsonValue) {
  return Array.isArray(value) ? value.filter(isBilingualBlock) : [];
}

/** 将数据库字段映射为现有阅读页使用的 Article 数据结构。 */
export function presentArticle(article: ArticleRecord) {
  const ossAudioKey = article.audioUrl ? getOssAudioKey(article.audioUrl) : null;
  return {
    id: article.id,
    date: article.date,
    title: { en: article.titleEn, zh: article.titleZh },
    summary: { en: article.summaryEn, zh: article.summaryZh },
    content: asContent(article.content),
    // 旧文章数据使用首字母大写，保持原有前端 Difficulty 枚举兼容。
    difficulty: article.difficulty,
    durationSeconds: article.durationSeconds,
    audioUrl: ossAudioKey ? getOssSignedUrl(ossAudioKey) : article.audioUrl ?? undefined,
    wordTimestamps: article.wordTimestamps ?? null,
  };
}
