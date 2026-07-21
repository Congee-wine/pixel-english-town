'use client';

import { SessionProvider } from 'next-auth/react';
import { ProgressProvider } from '@/contexts/ProgressContext';
import { PlazaProvider } from '@/contexts/PlazaContext';
import { AuthProvider } from '@/features/auth';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AuthProvider>
        <ProgressProvider>
          <PlazaProvider>{children}</PlazaProvider>
        </ProgressProvider>
      </AuthProvider>
    </SessionProvider>
  );
}
