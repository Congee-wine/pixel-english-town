import type { Prisma, PlazaActivityType } from '@prisma/client';

import { publishPlazaEvent, redis } from '../../lib/redis.js';

type ActivityRow = {
  id: string;
  type: PlazaActivityType;
  content: string;
  metadata: Prisma.JsonValue;
  createdAt: Date;
  user: { id: string; name: string | null };
};

export function serializeActivity(activity: ActivityRow) {
  const metadata = activity.metadata && typeof activity.metadata === 'object' && !Array.isArray(activity.metadata)
    ? Object.fromEntries(Object.entries(activity.metadata).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : null;
  return { id: activity.id, type: activity.type, content: activity.content, metadata, user: { id: activity.user.id, name: activity.user.name || '学习者' }, createdAt: activity.createdAt.toISOString() };
}

export async function publishLearningEvents(learningDate: string, activities: ActivityRow[]): Promise<void> {
  await redis.del(`plaza:leaderboard:daily:${learningDate}`, 'plaza:leaderboard:streak');
  await Promise.all(activities.map((activity) => publishPlazaEvent({ type: 'feed.created', activity: serializeActivity(activity) })));
  await Promise.all(['daily', 'streak'].map((board) => publishPlazaEvent({ type: 'leaderboard.updated', board })));
}
