import * as React from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '@/services/supabase';
import { currentSession } from '@/services/session';
import { migrateLocalDataOnce } from '@/services/placesService';

/** The server will not send another email yet, so asking again is pointless. */
export class EmailLimitError extends Error {}

export type UserRole = 'user' | 'mod' | 'admin';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  /** Role from the user's profile; null until known / signed out. */
  role: UserRole | null;
  /** True when the user is a moderator or admin. */
  isStaff: boolean;
  /** True while restoring the initial session from storage. */
  loading: boolean;
  /** True when the Supabase env vars are present in this bundle. */
  configured: boolean;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  /** `returnTo`: the path the link in the email opens. */
  signInWithEmail: (email: string, returnTo?: string) => Promise<void>;
  /**
   * Email + password signup. Resolves 'session' when signed in right away, or
   * 'confirm_email' when the project requires clicking a confirmation email.
   */
  signUpWithPassword: (
    email: string,
    password: string,
    username: string,
    returnTo?: string
  ) => Promise<'session' | 'confirm_email'>;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

/**
 * Belt-and-suspenders: the `handle_new_user` trigger already seeds a profile,
 * but older accounts may predate it. Non-fatal.
 */
async function ensureProfile(user: User): Promise<void> {
  const client = getSupabase();
  if (!client) return;
  try {
    await client
      .from('profiles')
      .upsert(
        { id: user.id, display_name: user.email?.split('@')[0] ?? null },
        { onConflict: 'id', ignoreDuplicates: true }
      );
    // First login on this device pushes any existing local notebook to cloud.
    await migrateLocalDataOnce();
  } catch {
    // Profile sync and migration are best-effort; ignore failures.
  }
}

async function fetchRole(user: User): Promise<UserRole> {
  const client = getSupabase();
  if (!client) return 'user';
  try {
    const { data } = await client.from('profiles').select('role').eq('id', user.id).maybeSingle();
    const role = (data as { role?: UserRole } | null)?.role;
    return role === 'admin' || role === 'mod' ? role : 'user';
  } catch {
    return 'user';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [session, setSession] = React.useState<Session | null>(null);
  const [role, setRole] = React.useState<UserRole | null>(null);
  const [loading, setLoading] = React.useState(configured);

  React.useEffect(() => {
    const client = getSupabase();
    if (!client) {
      setLoading(false);
      return;
    }
    let active = true;
    const onUser = (user: User | null) => {
      if (user) {
        void ensureProfile(user);
        void fetchRole(user).then((r) => active && setRole(r));
      } else {
        setRole(null);
      }
    };
    void currentSession(client)
      .catch(() => null)
      .then((restored) => {
        if (!active) return;
        // Someone may have signed in while this was waiting.
        setSession((now) => now ?? restored);
        setLoading(false);
        if (restored) onUser(restored.user);
      });
    const { data: sub } = client.auth.onAuthStateChange((event, next) => {
      // With no network the first event says "nobody" about a sign-in that only
      // needs renewing; `currentSession` above knows better.
      if (!next && event !== 'SIGNED_OUT') return;
      setSession(next);
      onUser(next?.user ?? null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      role,
      isStaff: role === 'admin' || role === 'mod',
      loading,
      configured,
      async signInWithPassword(email: string, password: string) {
        const client = getSupabase();
        if (!client) throw new Error('Supabase chưa được cấu hình trong bản build này.');
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) {
          if (/invalid login credentials/i.test(error.message)) {
            throw new Error('Email hoặc mật khẩu không đúng.');
          }
          if (/email not confirmed/i.test(error.message)) {
            throw new Error(
              'Email chưa được xác nhận. Mở email xác nhận đã gửi, hoặc dùng link đăng nhập qua email.'
            );
          }
          throw new Error(error.message);
        }
      },
      async signInWithEmail(email: string, returnTo = '') {
        const client = getSupabase();
        if (!client) throw new Error('Supabase chưa được cấu hình trong bản build này.');
        const { error } = await client.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: window.location.origin + returnTo },
        });
        if (error) {
          const status = (error as { status?: number }).status;
          if (/security purposes/i.test(error.message)) {
            throw new EmailLimitError('Vừa gửi một email rồi. Đợi một phút rồi thử lại.');
          }
          if (status === 429 || /rate limit/i.test(error.message)) {
            throw new EmailLimitError(
              'Đã gửi quá nhiều email đăng nhập. Hãy đợi ~1 giờ rồi thử lại, hoặc dùng link trong email gần nhất (vẫn còn hiệu lực).'
            );
          }
          throw new Error(error.message);
        }
      },
      async signUpWithPassword(email: string, password: string, username: string, returnTo = '') {
        const client = getSupabase();
        if (!client) throw new Error('Supabase chưa được cấu hình trong bản build này.');
        const { data, error } = await client.auth.signUp({
          email,
          password,
          // The signup trigger reads the username from here (migration 23).
          options: { emailRedirectTo: window.location.origin + returnTo, data: { username } },
        });
        if (error) {
          if (/already registered/i.test(error.message)) {
            throw new Error('Email này đã có tài khoản. Hãy đăng nhập.');
          }
          if (/password should be at least/i.test(error.message)) {
            throw new Error('Mật khẩu quá ngắn (tối thiểu 6 ký tự).');
          }
          const status = (error as { status?: number }).status;
          if (status === 429 || /rate limit/i.test(error.message)) {
            throw new Error('Đã gửi quá nhiều email. Hãy đợi một lát rồi thử lại.');
          }
          throw new Error(error.message);
        }
        // With "Confirm email" enabled Supabase returns a user but no session.
        // Note: for an existing confirmed email it may return a fake user with
        // empty identities — surface that as "already registered".
        if (data.session) return 'session';
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          throw new Error('Email này đã có tài khoản. Hãy đăng nhập.');
        }
        return 'confirm_email';
      },
      async signOut() {
        const client = getSupabase();
        if (!client) return;
        await client.auth.signOut();
      },
    }),
    [session, role, loading, configured]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
