import type { Session, SupabaseClient } from '@supabase/supabase-js';

/** How long to wait for an expired sign-in to be renewed before going on without. */
const RENEW_MS = 5000;

/**
 * The session supabase-js keeps on the device, expired or not. It clears this
 * itself when someone signs out or the server refuses to renew it.
 */
function storedSession(): Session | null {
  try {
    const host = new URL(import.meta.env.VITE_SUPABASE_URL as string).hostname;
    const saved = JSON.parse(
      localStorage.getItem(`sb-${host.split('.')[0]}-auth-token`) ?? 'null'
    ) as Session | null;
    return saved?.user?.id && saved.refresh_token ? saved : null;
  } catch {
    return null;
  }
}

/**
 * Who is signed in. A sign-in lasts an hour before it has to be renewed online,
 * and supabase-js answers "nobody" when it cannot: on a road with no signal that
 * put people on the login screen, in front of trips saved on their own phone.
 * An expired session opens nothing on the server; it only says whose copy to show.
 */
export async function currentSession(client: SupabaseClient): Promise<Session | null> {
  if (!navigator.onLine) {
    const stored = storedSession();
    if (stored) return stored;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const session = await Promise.race([
    client.auth.getSession().then(({ data }) => data.session),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), RENEW_MS);
    }),
  ]);
  clearTimeout(timer);
  // Still stored after "nobody" means it could not be renewed, not that it ended.
  return session ?? storedSession();
}
