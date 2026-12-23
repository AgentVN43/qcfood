import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { currentSession } from './session';

let client: SupabaseClient | null | undefined;

/** True when both Supabase env vars were baked into this bundle. */
export function isSupabaseConfigured(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
}

/** Returns the shared client, or null when Supabase is not configured. */
export function getSupabase(): SupabaseClient | null {
  if (client === undefined) {
    client = isSupabaseConfigured()
      ? createClient(
          import.meta.env.VITE_SUPABASE_URL as string,
          import.meta.env.VITE_SUPABASE_ANON_KEY as string
        )
      : null;
  }
  return client;
}

/** Shared client + signed-in user id, or null when not configured/signed out. */
export async function getAuthContext(): Promise<{ client: SupabaseClient; userId: string } | null> {
  const c = getSupabase();
  if (!c) return null;
  const userId = (await currentSession(c))?.user?.id;
  return userId ? { client: c, userId } : null;
}
