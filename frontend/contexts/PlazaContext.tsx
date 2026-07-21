'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { usePathname } from 'next/navigation';

import type { PlazaActivity, PlazaRealtimeEvent, PlazaSnapshot } from '@/types/plaza';
import { getPlazaSnapshot } from '@/features/plaza';
import { getAuthToken } from '@/features/auth';

type OnlineUpdatePayload = {
  count: number;
};

type PlazaContextValue = PlazaSnapshot & {
  realtimeActivity: PlazaActivity | null;
};

const initialState: PlazaSnapshot = {
  onlineCount: 0,
  activities: [],
  leaderboards: {
    daily: [],
    streak: [],
  },
  version: 0,
};

const initialContextValue: PlazaContextValue = {
  ...initialState,
  realtimeActivity: null,
};

const PlazaContext = createContext<PlazaContextValue>(initialContextValue);

export function PlazaProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<PlazaSnapshot>(initialState);
  const [realtimeActivity, setRealtimeActivity] = useState<PlazaActivity | null>(null);

  useEffect(() => {
    if (pathname !== '/plaza') return;
    // 快照是请求开始时的状态；若期间已收到 Socket 在线人数，不能用旧快照回写它。
    let hasRealtimeOnlineCount = false;

    const loadSnapshot = async () => {
      try {
        const snapshot = await getPlazaSnapshot();
        setState((current) => ({
          ...snapshot,
          onlineCount: hasRealtimeOnlineCount ? current.onlineCount : snapshot.onlineCount,
        }));
      } catch (error: unknown) {
        console.error('[plaza] 获取广场快照失败', error);
      }
    };

    void loadSnapshot();

    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3001';
    const socket = io(socketUrl, { path: '/socket.io/', auth: { token: getAuthToken() || '' } });

    socket.on('connect', () => {
      console.warn('[plaza] Socket.IO 已连接', { socketId: socket.id });
    });
    socket.on('connect_error', (error: Error) => {
      console.error('[plaza] Socket.IO 连接失败', error.message);
    });
    socket.on('disconnect', (reason) => {
      console.warn('[plaza] Socket.IO 已断开', { reason });
    });
    socket.on('plaza:online-update', ({ count }: OnlineUpdatePayload) => {
      hasRealtimeOnlineCount = true;
      setState((current) => ({ ...current, onlineCount: count }));
    });
    socket.on('plaza:feed', (event: PlazaRealtimeEvent) => {
      const activity = event.activity;
      if (!activity) return;

      setRealtimeActivity(activity);
      setState((current) => ({
        ...current,
        version: Math.max(current.version, event.version),
        activities: current.activities.some((currentActivity) => currentActivity.id === activity.id)
          ? current.activities
          : [activity, ...current.activities].slice(0, 50),
      }));
    });
    socket.on('plaza:leaderboard-update', () => {
      void loadSnapshot();
    });

    return () => {
      socket.disconnect();
      setRealtimeActivity(null);
    };
  }, [pathname]);

  return <PlazaContext.Provider value={{ ...state, realtimeActivity }}>{children}</PlazaContext.Provider>;
}

export function usePlaza() {
  return useContext(PlazaContext);
}
