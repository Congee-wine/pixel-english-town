'use client';

import { ProgressProvider } from '@/contexts/ProgressContext';
import { PlazaProvider } from '@/contexts/PlazaContext';
import { AuthProvider } from '@/features/auth';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ProgressProvider>
        <PlazaProvider>{children}</PlazaProvider>
      </ProgressProvider>
    </AuthProvider>
  );
}
