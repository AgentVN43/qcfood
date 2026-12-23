import { getAuthContext } from '@/services/supabase';
import type { TripMember, TripMemberRole } from '@/types';

/**
 * People on a trip. Two kinds in one table: an account (`userId` set, found by
 * username) and a guest (`userId` null, just a name someone typed). Both can pay
 * for things and be charged a share. RLS lives in 12-trip-hub.sql.
 */

interface MemberRow {
  id: string;
  trip_id: string;
  user_id: string | null;
  display_name: string;
  role: string;
  created_at: number;
}

const toMember = (row: MemberRow): TripMember => ({
  id: row.id,
  tripId: row.trip_id,
  userId: row.user_id,
  displayName: row.display_name,
  role: row.role === 'owner' ? 'owner' : 'editor',
  createdAt: row.created_at,
});

export async function getTripMembers(tripId: string): Promise<TripMember[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const { data, error } = await ctx.client
    .from('trip_members')
    .select('id,trip_id,user_id,display_name,role,created_at')
    .eq('trip_id', tripId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as MemberRow[]).map(toMember);
}

export interface FoundUser {
  id: string;
  username: string;
  displayName: string;
}

/**
 * Looks up one account by exact username. Exact match on purpose: a prefix search
 * would turn the member picker into a way to enumerate everyone's usernames.
 */
export async function findUserByUsername(username: string): Promise<FoundUser | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  const normalized = username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(normalized)) return null;
  const { data, error } = await ctx.client
    .from('profiles')
    .select('id,username,display_name')
    .eq('username', normalized)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as { id: string; username: string; display_name: string | null };
  return { id: row.id, username: row.username, displayName: row.display_name ?? row.username };
}

/** Adds an account to the trip. `userId` null adds a guest under `displayName`. */
export async function addTripMember(
  tripId: string,
  input: { userId: string | null; displayName: string }
): Promise<TripMember> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const name = input.displayName.trim();
  if (!name) throw new Error('Nhập tên người đi cùng.');
  const { data, error } = await ctx.client
    .from('trip_members')
    .insert({
      trip_id: tripId,
      user_id: input.userId,
      display_name: name,
      role: 'editor',
      created_at: Date.now(),
    })
    .select('id,trip_id,user_id,display_name,role,created_at')
    .single();
  // The unique index on (trip_id, user_id) is what actually prevents duplicates;
  // translate it instead of showing a Postgres error code.
  if (error) {
    if (error.code === '23505') throw new Error('Người này đã có trong chuyến.');
    throw new Error(error.message);
  }
  return toMember(data as MemberRow);
}

export async function renameTripMember(memberId: string, displayName: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const name = displayName.trim();
  if (!name) throw new Error('Tên không được để trống.');
  const { error } = await ctx.client
    .from('trip_members')
    .update({ display_name: name })
    .eq('id', memberId);
  if (error) throw new Error(error.message);
}

/**
 * Removes someone from the trip. The DB refuses while they still appear in an
 * expense (foreign keys are `on delete restrict`), which keeps a settlement from
 * silently losing a payer — tell the user to reassign those first.
 */
export async function removeTripMember(
  memberId: string
): Promise<{ ok: true } | { ok: false; reason: 'in_use' | 'owner' }> {
  const ctx = await getAuthContext();
  if (!ctx) return { ok: false, reason: 'in_use' };
  const { data: member } = await ctx.client
    .from('trip_members')
    .select('role')
    .eq('id', memberId)
    .maybeSingle();
  if ((member as { role?: TripMemberRole } | null)?.role === 'owner') {
    return { ok: false, reason: 'owner' };
  }
  const { data: gone, error } = await ctx.client
    .from('trip_members')
    .delete()
    .eq('id', memberId)
    .select('id');
  if (error) {
    if (error.code === '23503') return { ok: false, reason: 'in_use' };
    throw new Error(error.message);
  }
  // RLS refuses by deleting nothing, without an error.
  if (!gone || gone.length === 0) throw new Error('Bạn không có quyền bỏ người này.');
  return { ok: true };
}
