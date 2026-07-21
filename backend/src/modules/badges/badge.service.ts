import type { Prisma } from '@prisma/client';

export type BadgeMetric = 'totalArticlesCompleted' | 'currentStreak' | 'beginnerCount' | 'intermediateCount' | 'advancedCount';

export type BadgeDefinition = {
  id: string;
  name: string;
  description: string;
  icon: string;
  enabled: boolean;
  rule: { metric: BadgeMetric; minimum: number };
};

export type BadgeStats = {
  totalArticlesCompleted: number;
  currentStreak: number;
  beginnerCount: number;
  intermediateCount: number;
  advancedCount: number;
};

const metrics: BadgeMetric[] = ['totalArticlesCompleted', 'currentStreak', 'beginnerCount', 'intermediateCount', 'advancedCount'];

export const defaultBadges: BadgeDefinition[] = [
  { id: 'badge-first-step', name: '初次启程', description: '完成你的第一篇文章', icon: '🌱', enabled: true, rule: { metric: 'totalArticlesCompleted', minimum: 1 } },
  { id: 'badge-on-fire', name: '状态火热', description: '达成连续 3 天学习', icon: '🔥', enabled: true, rule: { metric: 'currentStreak', minimum: 3 } },
  { id: 'badge-scholar', name: '博学者', description: '累计完成 10 篇文章', icon: '📚', enabled: true, rule: { metric: 'totalArticlesCompleted', minimum: 10 } },
  { id: 'badge-master', name: '阅读大师', description: '完成一篇高级难度文章', icon: '🏆', enabled: true, rule: { metric: 'advancedCount', minimum: 1 } },
];

export function parseBadgeDefinitions(value: Prisma.JsonValue | null): BadgeDefinition[] | null {
  if (!Array.isArray(value) || !value.length) return null;
  const ids = new Set<string>();
  const badges: BadgeDefinition[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const badge = item as Partial<BadgeDefinition>;
    if (!badge.rule || typeof badge.id !== 'string' || !badge.id.trim() || ids.has(badge.id) || typeof badge.name !== 'string' || typeof badge.description !== 'string' || typeof badge.icon !== 'string' || (badge.enabled !== undefined && typeof badge.enabled !== 'boolean') || !metrics.includes(badge.rule.metric as BadgeMetric) || !Number.isInteger(badge.rule.minimum) || badge.rule.minimum < 1) return null;
    ids.add(badge.id);
    badges.push({ id: badge.id, name: badge.name, description: badge.description, icon: badge.icon, enabled: badge.enabled !== false, rule: { metric: badge.rule.metric as BadgeMetric, minimum: badge.rule.minimum } });
  }
  return badges;
}

export function earnedBadges(badges: BadgeDefinition[], existingIds: string[], stats: BadgeStats): BadgeDefinition[] {
  return badges.filter((badge) => badge.enabled && !existingIds.includes(badge.id) && stats[badge.rule.metric] >= badge.rule.minimum);
}
