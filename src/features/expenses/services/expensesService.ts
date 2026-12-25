import { getAuthContext } from '@/services/supabase';
import type { ExpenseSplit, TripExpense, UploadedImage } from '@/types';
import { TRAVEL_CATEGORY_IDS } from '@/lib/travelCategories';

/**
 * Trip expenses and their splits. Writes go through the `save_trip_expense` RPC
 * so an expense and its shares land in one transaction — the browser has none,
 * and a half-saved expense would corrupt the settlement.
 *
 * Tables, RLS and the RPC ship in 13-expenses.sql.
 */

interface ExpenseRow {
  id: string;
  trip_id: string;
  amount: number;
  description: string;
  category: string;
  expense_date: string;
  paid_by_member_id: string;
  receipt_image: UploadedImage | null;
  trip_place_id: string | null;
  created_by: string | null;
  created_at: number;
  updated_at: number;
}

export interface ExpenseInput {
  /** Omit to create; pass an id to edit. */
  id?: string;
  tripId: string;
  amount: number;
  description: string;
  category: string;
  expenseDate: string;
  paidByMemberId: string;
  receiptImage?: UploadedImage | null;
  /** The itinerary stop this was spent at. */
  tripPlaceId?: string | null;
  splits: ExpenseSplit[];
}

/** Catches what the RPC would reject, in words the user can act on. */
function assertValid(input: ExpenseInput): void {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('Nhập số tiền lớn hơn 0.');
  }
  if (!TRAVEL_CATEGORY_IDS.includes(input.category as (typeof TRAVEL_CATEGORY_IDS)[number])) {
    throw new Error('Nhóm chi tiêu không hợp lệ.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expenseDate)) throw new Error('Ngày chi không hợp lệ.');
  if (!input.paidByMemberId) throw new Error('Chọn người đã trả.');
  if (input.splits.length === 0) throw new Error('Chọn ít nhất một người để chia.');
  if (input.splits.some((s) => !Number.isInteger(s.shareAmount) || s.shareAmount < 0)) {
    throw new Error('Phần chia không hợp lệ.');
  }
  const total = input.splits.reduce((sum, s) => sum + s.shareAmount, 0);
  if (total !== input.amount) throw new Error('Tổng phần chia phải bằng số tiền.');
}

export async function getTripExpenses(tripId: string): Promise<TripExpense[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const { data: rows, error } = await ctx.client
    .from('trip_expenses')
    .select(
      'id,trip_id,amount,description,category,expense_date,paid_by_member_id,receipt_image,trip_place_id,created_by,created_at,updated_at'
    )
    .eq('trip_id', tripId)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);

  const expenses = (rows ?? []) as ExpenseRow[];
  if (expenses.length === 0) return [];

  const { data: splitRows, error: splitError } = await ctx.client
    .from('trip_expense_splits')
    .select('expense_id,member_id,share_amount')
    .in(
      'expense_id',
      expenses.map((e) => e.id)
    );
  if (splitError) throw new Error(splitError.message);

  const byExpense = new Map<string, ExpenseSplit[]>();
  for (const row of (splitRows ?? []) as {
    expense_id: string;
    member_id: string;
    share_amount: number;
  }[]) {
    const list = byExpense.get(row.expense_id) ?? [];
    list.push({ memberId: row.member_id, shareAmount: row.share_amount });
    byExpense.set(row.expense_id, list);
  }

  return expenses.map((row) => ({
    id: row.id,
    tripId: row.trip_id,
    amount: row.amount,
    description: row.description ?? '',
    category: row.category,
    expenseDate: row.expense_date,
    paidByMemberId: row.paid_by_member_id,
    receiptImage: row.receipt_image,
    tripPlaceId: row.trip_place_id,
    createdBy: row.created_by,
    splits: byExpense.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

/** Creates or updates an expense with its splits. Returns the expense id. */
export async function saveExpense(input: ExpenseInput): Promise<string> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  assertValid(input);
  const { data, error } = await ctx.client.rpc('save_trip_expense', {
    p_id: input.id ?? null,
    p_trip_id: input.tripId,
    p_amount: input.amount,
    p_description: input.description,
    p_category: input.category,
    p_expense_date: input.expenseDate,
    p_paid_by_member_id: input.paidByMemberId,
    p_receipt_image: input.receiptImage ?? null,
    p_splits: input.splits,
    p_trip_place_id: input.tripPlaceId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  // Splits cascade with the expense.
  const { error } = await ctx.client.from('trip_expenses').delete().eq('id', expenseId);
  if (error) throw new Error(error.message);
}
