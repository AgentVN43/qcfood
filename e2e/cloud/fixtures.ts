import type { Page, Route } from '@playwright/test';

/**
 * These tests run against a build configured with a fake Supabase project, and
 * every request to it is answered here. Nothing talks to a real server: the
 * point is to exercise the screens' own logic (wizard steps, settlement maths,
 * vote tallies, the public share page), not Supabase itself.
 */

export const SUPABASE_URL = 'https://supabase.e2e.test';

/** supabase-js derives this from the project URL's first hostname label. */
const STORAGE_KEY = 'sb-supabase-auth-token';

export const ME = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'e2e@example.com',
};

/** Rows the mocked database hands back, per table. Mutated by POST/PATCH. */
export interface CloudState {
  trips: Record<string, unknown>[];
  trip_members: Record<string, unknown>[];
  trip_places: Record<string, unknown>[];
  trip_expenses: Record<string, unknown>[];
  trip_expense_splits: Record<string, unknown>[];
  trip_memories: Record<string, unknown>[];
  places: Record<string, unknown>[];
  destinations: Record<string, unknown>[];
  categories: Record<string, unknown>[];
  tags: Record<string, unknown>[];
  profiles: Record<string, unknown>[];
  /** Answers for `rpc(name, args)` calls, by function name. */
  rpc: Record<string, unknown>;
}

export function emptyState(): CloudState {
  return {
    trips: [],
    trip_members: [],
    trip_places: [],
    trip_expenses: [],
    trip_expense_splits: [],
    trip_memories: [],
    places: [],
    destinations: [],
    categories: [],
    tags: [],
    profiles: [],
    rpc: {},
  };
}

/** Puts a non-expired session in storage so the auth gate opens. */
export async function signIn(page: Page): Promise<void> {
  await page.addInitScript(
    ([key, user]) => {
      const session = {
        access_token: 'e2e-access-token',
        refresh_token: 'e2e-refresh-token',
        token_type: 'bearer',
        expires_in: 3600,
        // Far enough ahead that supabase-js never tries to refresh it.
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: (user as { id: string }).id,
          email: (user as { email: string }).email,
          aud: 'authenticated',
          role: 'authenticated',
          app_metadata: {},
          user_metadata: {},
          created_at: new Date().toISOString(),
        },
      };
      window.localStorage.setItem(key as string, JSON.stringify(session));
    },
    [STORAGE_KEY, ME] as const
  );
}

function tableOf(url: URL): string {
  // /rest/v1/<table>?select=...
  return url.pathname.replace(/^\/rest\/v1\//, '').split('?')[0] ?? '';
}

/**
 * Answers every Supabase request from `state`. Filters are ignored on purpose:
 * each test seeds only the rows that test needs, so returning the whole table
 * is both simpler and easier to read than reimplementing PostgREST.
 */
export async function mockSupabase(page: Page, state: CloudState): Promise<void> {
  await page.route(`${SUPABASE_URL}/**`, async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();

    if (url.pathname.startsWith('/auth/v1/')) {
      if (url.pathname.endsWith('/user')) {
        return route.fulfill({ json: { ...ME, aud: 'authenticated' } });
      }
      return route.fulfill({ json: {} });
    }

    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = url.pathname.split('/').pop() ?? '';
      const answer = state.rpc[fn];
      return route.fulfill({ json: answer === undefined ? null : answer });
    }

    const table = tableOf(url) as keyof CloudState;
    const rows = Array.isArray(state[table]) ? (state[table] as Record<string, unknown>[]) : [];

    if (method === 'GET') {
      return route.fulfill({ json: rows });
    }

    if (method === 'POST' || method === 'PATCH') {
      let body: Record<string, unknown> | Record<string, unknown>[] = {};
      try {
        body = JSON.parse(request.postData() ?? '{}') as Record<string, unknown>;
      } catch {
        body = {};
      }
      const written = (Array.isArray(body) ? body : [body]).map((row, index) => ({
        id: `new-${table}-${rows.length + index}`,
        created_at: Date.now(),
        ...row,
      }));
      if (method === 'POST') rows.push(...written);
      // `.select().single()` expects an object; a bare list is fine otherwise.
      const wantsSingle = (request.headers()['accept'] ?? '').includes('vnd.pgrst.object');
      return route.fulfill({ json: wantsSingle ? written[0] : written });
    }

    if (method === 'DELETE') {
      rows.length = 0;
      return route.fulfill({ json: [] });
    }

    return route.fulfill({ json: [] });
  });
}

/** Stops ImageKit and OpenStreetMap requests from hanging the page. */
export async function mockMedia(page: Page): Promise<void> {
  await page.route('https://ik.imagekit.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from([0x89, 0x50, 0x4e, 0x47]) })
  );
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from([0x89, 0x50, 0x4e, 0x47]) })
  );
}

export const TRIP_ID = '11111111-1111-4111-8111-111111111111';

/** A two-person trip to Đà Lạt, used by most of these specs. */
export function seedTrip(state: CloudState): CloudState {
  state.destinations.push({
    id: 'dalat',
    name: 'Đà Lạt',
    image_url: 'https://ik.imagekit.io/e2etest/dalat.jpg',
    sort_order: 1,
    created_at: 1,
    updated_at: 1,
  });
  state.trips.push({
    id: TRIP_ID,
    user_id: ME.id,
    name: 'Đà Lạt 3 ngày 2 đêm',
    destination_id: 'dalat',
    start_date: '2026-02-01',
    end_date: '2026-02-03',
    mode: 'planned',
    budget: 3_000_000,
    notes: '',
    is_shared: false,
    share_code: null,
    created_at: 1,
    updated_at: 1,
  });
  state.trip_members.push(
    { id: 'mem-1', trip_id: TRIP_ID, user_id: ME.id, display_name: 'Tôi', role: 'owner', created_at: 1 },
    { id: 'mem-2', trip_id: TRIP_ID, user_id: null, display_name: 'Lan', role: 'editor', created_at: 2 }
  );
  state.profiles.push({ id: ME.id, username: 'toi', display_name: 'Tôi', role: 'user' });
  return state;
}
