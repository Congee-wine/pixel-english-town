import Redis from 'ioredis';

import { env } from '../config/env.js';

export const redis = new Redis(env.redisUrl, {
  maxRetriesPerRequest: 1,
  enableReadyCheck: true,
});

redis.on('error', (error: Error) => {
  console.error('[redis] connection error:', error.message);
});

export async function publishPlazaEvent(payload: object): Promise<void> {
  const version = await redis.incr('plaza:version');
  await redis.publish('plaza:events', JSON.stringify({ ...payload, version }));
}
