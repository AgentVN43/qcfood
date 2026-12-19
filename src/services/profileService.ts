import { getAuthContext } from './supabase';

/** The signed-in user's own profile fields that they can edit. */
export interface MyProfile {
  displayName: string;
  username: string | null;
}

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

/**
 * Validates a username the same way the DB constraint does, so the user gets a
 * sentence instead of a constraint violation. Returns null when it's fine.
 */
export function validateUsername(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (v.length < 3) return 'Tên đăng nhập cần ít nhất 3 ký tự.';
  if (v.length > 20) return 'Tên đăng nhập tối đa 20 ký tự.';
  if (!USERNAME_PATTERN.test(v)) return 'Chỉ dùng chữ thường, số và dấu gạch dưới.';
  return null;
}

export async function getMyProfile(): Promise<MyProfile | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  const { data, error } = await ctx.client
    .from('profiles')
    .select('display_name,username')
    .eq('id', ctx.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as { display_name: string | null; username: string | null };
  return { displayName: row.display_name ?? '', username: row.username };
}

/**
 * Claims a username. It is stored lowercase; the unique index decides the race
 * between two people claiming the same one, so a duplicate is reported, never
 * guessed at by checking first.
 */
export async function setMyUsername(username: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const normalized = username.trim().toLowerCase();
  const problem = validateUsername(normalized);
  if (problem) throw new Error(problem);
  const { error } = await ctx.client
    .from('profiles')
    .update({ username: normalized })
    .eq('id', ctx.userId);
  if (error) {
    if (error.code === '23505') throw new Error('Tên đăng nhập này đã có người dùng.');
    throw new Error(error.message);
  }
}
