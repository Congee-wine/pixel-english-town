import { createServer } from 'node:http';
import Redis from 'ioredis';
import { Server } from 'socket.io';

import { authenticateSocket } from './socket/auth.mjs';
import { config } from './socket/config.mjs';
import { subscribePlazaEvents, notifyEnterPlaza } from './socket/plaza-events.mjs';
import { createPresenceStore } from './socket/presence.mjs';

const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, enableReadyCheck: true, lazyConnect: true });
try {
  await redis.connect();
  console.warn('[socket] Redis 连接成功:', config.redisUrl);
} catch (error) {
  console.error('[socket] Redis 连接失败，Socket.IO 无法启动', error);
  process.exit(1);
}

const subscriber = redis.duplicate({ maxRetriesPerRequest: null });
const httpServer = createServer();
const io = new Server(httpServer, {
  path: '/socket.io/',
  cors: { origin: config.allowedOrigins, credentials: true },
});
const presence = createPresenceStore(redis);

io.use(authenticateSocket(config.jwtSecret));
io.on('connection', async (socket) => {
  const userId = socket.data.userId;
  const member = `${socket.id}|${userId}`;
  let refreshTimer;
  try {
    const count = await presence.upsert(member);
    await socket.join('plaza');
    io.to('plaza').emit('plaza:online-update', { count });
    void notifyEnterPlaza(userId, config).catch((error) => console.error('[socket] 调用进入广场接口失败', error));
    refreshTimer = setInterval(async () => {
      try { io.to('plaza').emit('plaza:online-update', { count: await presence.upsert(member) }); }
      catch (error) { console.error('[socket] 在线状态续期失败', error); }
    }, presence.refreshMs);
  } catch (error) {
    console.error('[socket] 写入在线状态失败', error);
    socket.disconnect(true);
    return;
  }
  socket.on('disconnect', async () => {
    if (refreshTimer) clearInterval(refreshTimer);
    try { io.to('plaza').emit('plaza:online-update', { count: await presence.remove(member) }); }
    catch (error) { console.error('[socket] 清理在线状态失败', error); }
  });
});

await subscribePlazaEvents(subscriber, io);
redis.on('error', (error) => console.error('[socket] Redis 命令连接错误', error.message));
subscriber.on('error', (error) => console.error('[socket] Redis 订阅连接错误', error.message));
httpServer.listen(config.port, () => console.warn(`Socket.IO listening on ${config.port}`));
