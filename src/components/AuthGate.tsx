import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { SplashScreen } from '@/components/SplashScreen';
import { LoginScreen } from '@/pages/Login';
import { useAuth } from '@/hooks/useAuth';
import { pendingInvite } from '@/lib/pendingInvite';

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
  // Signed in on the way to an invite, but the email link opened the app here.
  const invite = user ? pendingInvite() : null;
  if (invite) return <Navigate to={`/invite/${invite}`} replace />;
  return <>{children}</>;
}
