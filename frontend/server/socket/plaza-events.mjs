export async function notifyEnterPlaza(userId, config) {
  const response = await fetch(`${config.expressApiUrl.replace(/\/$/, '')}/internal/plaza/enter`, {
    method: 'POST',
    headers: { authorization: `Bearer ${config.plazaInternalSecret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ userId }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) console.error('[socket] 创建进入广场动态失败', { status: response.status, response: await response.text() });
}

export async function subscribePlazaEvents(subscriber, io) {
  await subscriber.subscribe('plaza:events');
  subscriber.on('message', (_channel, message) => {
    try {
      const event = JSON.parse(message);
      if (event.type === 'leaderboard.updated') io.to('plaza').emit('plaza:leaderboard-update', event);
      if (event.type === 'feed.created') io.to('plaza').emit('plaza:feed', event);
    } catch (error) {
      console.error('[socket] 广场事件格式错误', error);
    }
  });
}
