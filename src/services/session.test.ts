import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentSession } from './session';

const KEY = 'sb-demo-auth-token';
const stored = { user: { id: 'an' }, refresh_token: 'r', access_token: 'a' };
const client = (session: unknown) =>
  ({ auth: { getSession: async () => ({ data: { session } }) } }) as unknown as SupabaseClient;

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://demo.supabase.co');
  localStorage.removeItem(KEY);
});
afterEach(() => vi.unstubAllEnvs());

describe('currentSession', () => {
  it('keeps someone signed in when their session could not be renewed', async () => {
    localStorage.setItem(KEY, JSON.stringify(stored));
    expect((await currentSession(client(null)))?.user.id).toBe('an');
  });

  it('is nobody once signed out', async () => {
    expect(await currentSession(client(null))).toBeNull();
  });
});
