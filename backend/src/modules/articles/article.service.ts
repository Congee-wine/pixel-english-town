import { prisma } from '../../lib/prisma.js';
import { presentArticle } from './article.presenter.js';

const articleSelect = {
  id: true,
  date: true,
  titleEn: true,
  titleZh: true,
  summaryEn: true,
  summaryZh: true,
  content: true,
  difficulty: true,
  durationSeconds: true,
  audioUrl: true,
  wordTimestamps: true,
} as const;

/** 阅读页文章书架：按日期从新到旧返回。 */
export async function listArticles() {
  const articles = await prisma.article.findMany({ select: articleSelect, orderBy: { date: 'desc' } });
  return articles.map(presentArticle);
}

/** 为未来独立文章详情页保留的查询接口。 */
export async function getArticleById(articleId: string) {
  const article = await prisma.article.findUnique({ where: { id: articleId }, select: articleSelect });
  return article ? presentArticle(article) : null;
}
