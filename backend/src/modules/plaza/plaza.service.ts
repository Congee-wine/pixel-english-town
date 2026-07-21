import { randomUUID } from 'node:crypto';
import { PlazaActivityType } from '@prisma/client';

import { prisma } from '../../lib/prisma.js';
import { getShanghaiDate } from '../../lib/date.js';
import { publishPlazaEvent, redis } from '../../lib/redis.js';
import { serializeActivity } from './plaza.events.js';

const presenceKey = 'plaza:presence';
const leaderboardLimit = 50;

const countOnlineUsersScript = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
local users = {}
local count = 0
for _, member in ipairs(redis.call('ZRANGE', KEYS[1], 0, -1)) do
  local separator = string.find(member, '|', 1, true)
  if separator then
    local userId = string.sub(member, separator + 1)
    if not users[userId] then users[userId] = true; count = count + 1 end
  end
end
return count`;

function subtractDays(dateText: string, days: number): string {
  const date = new Date(`${dateText}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

async function readCache<T>(key: string): Promise<T | null> {
  const value = await redis.get(key);
  return value ? JSON.parse(value) as T : null;
}

async function getDailyLeaderboard() {
  const date = getShanghaiDate();
  const key = `plaza:leaderboard:daily:${date}`;
  const cached = await readCache<object[]>(key);
  if (cached) return cached;
  const grouped = await prisma.articleCompletion.groupBy({ by: ['userId'], where: { learningDate: date }, _count: { _all: true }, _min: { completedAt: true } });
  const users = grouped.length ? await prisma.user.findMany({ where: { id: { in: grouped.map((item) => item.userId) } }, select: { id: true, name: true } }) : [];
  const names = new Map(users.map((user) => [user.id, user.name || '学习者']));
  const result = grouped.map((item) => ({ userId: item.userId, name: names.get(item.userId) || '学习者', completedArticles: item._count._all, firstCompletedAt: item._min.completedAt ?? new Date(0) }))
    .sort((left, right) => right.completedArticles - left.completedArticles || left.firstCompletedAt.getTime() - right.firstCompletedAt.getTime())
    .slice(0, leaderboardLimit).map((item, index) => ({ rank: index + 1, ...item, firstCompletedAt: item.firstCompletedAt.toISOString() }));
  await redis.set(key, JSON.stringify(result), 'EX', 86_400);
  return result;
}

async function getStreakLeaderboard() {
  const key = 'plaza:leaderboard:streak';
  const cached = await readCache<object[]>(key);
  if (cached) return cached;
  const progressRows = await prisma.userProgress.findMany({ where: { currentStreak: { gt: 0 }, lastCompletedDate: { not: null } }, select: { userId: true, currentStreak: true, lastCompletedDate: true, user: { select: { name: true } } } });
  const completions = progressRows.length ? await prisma.articleCompletion.findMany({ where: { userId: { in: progressRows.map((item) => item.userId) } }, select: { userId: true, learningDate: true, completedAt: true } }) : [];
  const result = progressRows.map((item) => {
    const lastCompletedDate = item.lastCompletedDate!;
    const cycleStart = subtractDays(lastCompletedDate, item.currentStreak - 1);
    const cycle = completions.filter((entry) => entry.userId === item.userId && entry.learningDate >= cycleStart && entry.learningDate <= lastCompletedDate);
    const lastCompletedAt = cycle.reduce<Date | null>((latest, entry) => !latest || entry.completedAt > latest ? entry.completedAt : latest, null) ?? new Date(0);
    return { userId: item.userId, name: item.user.name || '学习者', streakDays: item.currentStreak, completedArticles: cycle.length, lastCompletedAt };
  }).sort((left, right) => right.streakDays - left.streakDays || right.completedArticles - left.completedArticles || right.lastCompletedAt.getTime() - left.lastCompletedAt.getTime())
    .slice(0, leaderboardLimit).map((item, index) => ({ rank: index + 1, ...item, lastCompletedAt: item.lastCompletedAt.toISOString() }));
  await redis.set(key, JSON.stringify(result), 'EX', 3_600);
  return result;
}

export async function getPlazaSnapshot() {
  const [activityRows, onlineCount, daily, streak, version] = await Promise.all([
    prisma.plazaActivity.findMany({ take: 50, orderBy: { createdAt: 'desc' }, include: { user: { select: { id: true, name: true } } } }),
    redis.eval(countOnlineUsersScript, 1, presenceKey, Date.now()).then(Number).catch(() => 0),
    getDailyLeaderboard(), getStreakLeaderboard(), redis.get('plaza:version').catch(() => '0'),
  ]);
  return { onlineCount, activities: activityRows.map(serializeActivity), leaderboards: { daily, streak }, version: Number(version || 0) };
}

const enterCooldownSeconds = 5 * 60;

export async function createEnterPlazaActivity(userId: string) {
  const cooldownKey = `plaza:enter-cooldown:${userId}`;
  const requestId = randomUUID();
  const acquired = await redis.set(cooldownKey, requestId, 'EX', enterCooldownSeconds, 'NX');
  if (!acquired) return { created: false, activity: null };

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
  if (!user) {
    await redis.eval("if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0", 1, cooldownKey, requestId);
    return null;
  }
  const activity = await prisma.plazaActivity.create({
    data: { userId: user.id, type: PlazaActivityType.ENTER_PLAZA, content: `${user.name || '学习者'} 进入了学习广场` },
    include: { user: { select: { id: true, name: true } } },
  });
  const payload = serializeActivity(activity);
  await publishPlazaEvent({ type: 'feed.created', activity: payload });
  return { created: true, activity: payload };
}
