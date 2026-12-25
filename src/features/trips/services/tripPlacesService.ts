import { getAuthContext } from '@/services/supabase';
import { TRAVEL_CATEGORY_IDS } from '@/lib/travelCategories';
import type { TimeSlot, TripPlaceItem, TripPlaceStatus, VoteValue } from '@/types';

const COLUMNS =
  'id,trip_id,place_id,status,travel_category,title,lat,lng,source_url,note,day_number,time_slot,sort_order,votes,no_expense,added_by,created_at';

interface ItemRow {
  id: string;
  trip_id: string;
  place_id: string | null;
  status: string;
  travel_category: string;
  title: string | null;
  lat: number | null;
  lng: number | null;
  source_url: string | null;
  note: string | null;
  day_number: number | null;
  time_slot: string | null;
  sort_order: number | null;
  votes: Record<string, string> | null;
  no_expense: boolean | null;
  added_by: string | null;
  created_at: number;
}

const STATUSES: readonly TripPlaceStatus[] = ['inbox', 'planned', 'rejected'];
/** Matches the trip_places_slot_len_check constraint in the database. */
const MAX_SLOT_LEN = 40;

function toItem(row: ItemRow): TripPlaceItem {
  // Only keep votes we understand: the column is jsonb and a future value
  // shouldn't make the tally lie.
  const votes: Record<string, VoteValue> = {};
  for (const [userId, vote] of Object.entries(row.votes ?? {})) {
    if (vote === 'yes' || vote === 'no') votes[userId] = vote;
  }
  return {
    id: row.id,
    tripId: row.trip_id,
    placeId: row.place_id,
    status: STATUSES.includes(row.status as TripPlaceStatus)
      ? (row.status as TripPlaceStatus)
      : 'inbox',
    travelCategory: row.travel_category,
    title: row.title ?? '',
    lat: row.lat,
    lng: row.lng,
    sourceUrl: row.source_url,
    note: row.note ?? '',
    dayNumber: row.day_number,
    // Any slot id the trip's own rhythm defines; an id from a rhythm the trip
    // has since left still reads back, and sorts last rather than vanishing.
    timeSlot: row.time_slot && row.time_slot.length <= MAX_SLOT_LEN ? row.time_slot : null,
    sortOrder: row.sort_order ?? 0,
    votes,
    noExpense: row.no_expense ?? false,
    addedBy: row.added_by,
    createdAt: row.created_at,
  };
}

export interface NewTripPlace {
  tripId: string;
  placeId?: string | null;
  travelCategory: string;
  title: string;
  lat?: number | null;
  lng?: number | null;
  sourceUrl?: string | null;
  note?: string;
  /** Straight onto the board instead of the inbox. */
  status?: TripPlaceStatus;
  dayNumber?: number | null;
  timeSlot?: TimeSlot | null;
}

function assertValid(input: NewTripPlace): void {
  if (!input.tripId) throw new Error('Thiếu chuyến đi.');
  if (!input.placeId && !input.title.trim()) {
    throw new Error('Nhập tên địa điểm hoặc chọn một nơi đã lưu.');
  }
  if (!TRAVEL_CATEGORY_IDS.includes(input.travelCategory as never)) {
    throw new Error('Nhóm không hợp lệ.');
  }
  if (input.dayNumber != null && (!Number.isInteger(input.dayNumber) || input.dayNumber < 1)) {
    throw new Error('Ngày không hợp lệ.');
  }
  // The set of slots belongs to the trip's rhythm, so there is no list to check
  // against here; the length bound is what the database also enforces.
  if (input.timeSlot != null && input.timeSlot.length > MAX_SLOT_LEN) {
    throw new Error('Buổi không hợp lệ.');
  }
  const { lat, lng } = input;
  if ((lat == null) !== (lng == null)) throw new Error('Toạ độ thiếu một nửa.');
  if (lat != null && lng != null) {
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new Error('Vĩ độ không hợp lệ.');
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw new Error('Kinh độ không hợp lệ.');
  }
}

/** Everything in one trip: inbox, board and rejected, oldest-ordered per day. */
export async function getTripPlaces(tripId: string): Promise<TripPlaceItem[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const { data, error } = await ctx.client
    .from('trip_places')
    .select(COLUMNS)
    .eq('trip_id', tripId)
    .order('day_number', { ascending: true, nullsFirst: true })
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as ItemRow[]).map(toItem);
}

export async function addTripPlace(input: NewTripPlace): Promise<TripPlaceItem | null> {
  assertValid(input);
  const ctx = await getAuthContext();
  if (!ctx) return null;
  const { data, error } = await ctx.client
    .from('trip_places')
    .insert({
      trip_id: input.tripId,
      place_id: input.placeId ?? null,
      status: input.status ?? 'inbox',
      travel_category: input.travelCategory,
      title: input.title.trim(),
      lat: input.lat ?? null,
      lng: input.lng ?? null,
      source_url: input.sourceUrl ?? null,
      note: input.note?.trim() ?? '',
      day_number: input.dayNumber ?? null,
      time_slot: input.timeSlot ?? null,
      added_by: ctx.userId,
      // Suggesting a place is a vote for it; asking again was a wasted tap.
      // Kept on a stop that skips the inbox too, in case it is sent back there.
      votes: { [ctx.userId]: 'yes' },
      created_at: Date.now(),
    })
    .select(COLUMNS)
    .single();
  if (error) {
    // The partial unique index fires only for a saved place already in the inbox.
    if (error.code === '23505') throw new Error('Địa điểm này đã có trong hộp gom.');
    throw new Error(error.message);
  }
  return toItem(data as ItemRow);
}

/** Casts the signed-in user's vote, or clears it when `vote` is null. */
export async function voteTripPlace(itemId: string, vote: VoteValue | null): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  // An RPC, not an update: a plain write would replace the whole votes object
  // and silently drop everyone else's vote.
  const { error } = await ctx.client.rpc('vote_trip_place', { p_item: itemId, p_vote: vote });
  if (error) throw new Error(error.message);
}

export interface SchedulePatch {
  status?: TripPlaceStatus;
  dayNumber?: number | null;
  timeSlot?: TimeSlot | null;
  sortOrder?: number;
  note?: string;
  travelCategory?: string;
  noExpense?: boolean;
}

/** Moves an item on the board, or in and out of the inbox. */
export async function updateTripPlace(itemId: string, patch: SchedulePatch): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const payload: Record<string, unknown> = {};
  if (patch.status !== undefined) payload['status'] = patch.status;
  if (patch.dayNumber !== undefined) payload['day_number'] = patch.dayNumber;
  if (patch.timeSlot !== undefined) payload['time_slot'] = patch.timeSlot;
  if (patch.sortOrder !== undefined) payload['sort_order'] = patch.sortOrder;
  if (patch.note !== undefined) payload['note'] = patch.note.trim();
  if (patch.noExpense !== undefined) payload['no_expense'] = patch.noExpense;
  if (patch.travelCategory !== undefined) {
    if (!TRAVEL_CATEGORY_IDS.includes(patch.travelCategory as never)) {
      throw new Error('Nhóm không hợp lệ.');
    }
    payload['travel_category'] = patch.travelCategory;
  }
  if (Object.keys(payload).length === 0) return;
  const { error } = await ctx.client.from('trip_places').update(payload).eq('id', itemId);
  if (error) throw new Error(error.message);
}

export async function removeTripPlace(itemId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client.from('trip_places').delete().eq('id', itemId);
  if (error) throw new Error(error.message);
}

/**
 * Which of my trips already hold this place. RLS limits the rows to trips I am
 * a member of, so one query answers it for every trip at once.
 */
export async function getTripIdsWithPlace(placeId: string): Promise<Set<string>> {
  const ctx = await getAuthContext();
  if (!ctx) return new Set();
  const { data, error } = await ctx.client
    .from('trip_places')
    .select('trip_id')
    .eq('place_id', placeId);
  if (error) throw new Error(error.message);
  return new Set(((data ?? []) as { trip_id: string }[]).map((row) => row.trip_id));
}
