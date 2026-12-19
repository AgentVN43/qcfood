import type { ReactNode } from 'react';
import { SplashScreen } from '@/components/SplashScreen';
import { LoginScreen } from '@/pages/Login';
import { useAuth } from '@/hooks/useAuth';

/**
 * Gates the app behind login when Supabase is configured: splash while the session
 * restores, login screen when signed out. When Supabase is not configured (local-only
 * build or tests) it renders its children directly.
 *
 * It wraps only the private routes, so a public one — a shared trip at `/t/:shareCode`
 * — can sit beside it in the route table and open without an account.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { configured, loading, user } = useAuth();
  if (configured && loading) return <SplashScreen />;
  if (configured && !user) return <LoginScreen />;
  return <>{children}</>;
}
