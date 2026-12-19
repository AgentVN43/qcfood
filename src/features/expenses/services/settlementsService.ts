import { getAuthContext } from '@/services/supabase';

/** One real transfer between two members, recorded so the debt clears. */
export interface Settlement {
  id: string;
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  note: string;
  settledAt: number;
  createdBy: string;
}

interface SettlementRow {
  id: string;
  trip_id: string;
  from_member_id: string;
  to_member_id: string;
  amount: number;
  note: string | null;
  settled_at: number;
  created_by: string;
}

const COLUMNS = 'id,trip_id,from_member_id,to_member_id,amount,note,settled_at,created_by';

function toSettlement(row: SettlementRow): Settlement {
  return {
    id: row.id,
    tripId: row.trip_id,
    fromMemberId: row.from_member_id,
    toMemberId: row.to_member_id,
    amount: row.amount,
    note: row.note ?? '',
    settledAt: row.settled_at,
    createdBy: row.created_by,
  };
}

export async function getTripSettlements(tripId: string): Promise<Settlement[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const { data, error } = await ctx.client
    .from('trip_settlements')
    .select(COLUMNS)
    .eq('trip_id', tripId)
    .order('settled_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as SettlementRow[]).map(toSettlement);
}

export interface NewSettlement {
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  note?: string;
}

export async function addSettlement(input: NewSettlement): Promise<Settlement | null> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('Số tiền phải lớn hơn 0.');
  }
  if (input.fromMemberId === input.toMemberId) {
    throw new Error('Người trả và người nhận phải khác nhau.');
  }
  const ctx = await getAuthContext();
  if (!ctx) return null;
  const { data, error } = await ctx.client
    .from('trip_settlements')
    .insert({
      trip_id: input.tripId,
      from_member_id: input.fromMemberId,
      to_member_id: input.toMemberId,
      amount: input.amount,
      note: input.note?.trim() ?? '',
      settled_at: Date.now(),
      created_by: ctx.userId,
      created_at: Date.now(),
    })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return toSettlement(data as SettlementRow);
}

/** Undo a transfer that was recorded by mistake. */
export async function removeSettlement(settlementId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client.from('trip_settlements').delete().eq('id', settlementId);
  if (error) throw new Error(error.message);
}
