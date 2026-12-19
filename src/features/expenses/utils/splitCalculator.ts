import type { ExpenseSplit, TripExpense } from '@/types';

/**
 * Splitwise-lite maths. Everything here is whole VND and every function is pure,
 * so the settlement can be tested without a database.
 *
 * Two invariants hold throughout:
 *  - the shares of one expense always sum to its amount (no dong disappears);
 *  - across a trip, what everyone is owed equals what everyone owes, so the
 *    balances always sum to zero.
 */

export interface MemberBalance {
  memberId: string;
  /** What they paid out across the trip. */
  paid: number;
  /** What they were charged across the trip. */
  owed: number;
  /** paid − owed. Positive = the trip owes them; negative = they owe the trip. */
  net: number;
}

export interface Transfer {
  fromMemberId: string;
  toMemberId: string;
  amount: number;
}

/**
 * Splits an amount evenly, handing the leftover dong to the first members in the
 * list one at a time. 100.000 ₫ over 3 people becomes 33.334 + 33.333 + 33.333,
 * never 33.333 × 3 with a dong lost.
 */
export function splitEvenly(amount: number, memberIds: string[]): ExpenseSplit[] {
  if (memberIds.length === 0) return [];
  const base = Math.floor(amount / memberIds.length);
  let remainder = amount - base * memberIds.length;
  return memberIds.map((memberId) => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return { memberId, shareAmount: base + extra };
  });
}

/** True when an expense's shares add up to its amount — the DB can't check this. */
export function splitsAreBalanced(expense: TripExpense): boolean {
  const total = expense.splits.reduce((sum, s) => sum + s.shareAmount, 0);
  return total === expense.amount;
}

/**
 * Totals per member across the trip. Members with no activity are included with
 * zeroes so the summary can list everyone.
 */
export function computeBalances(
  expenses: TripExpense[],
  memberIds: string[]
): MemberBalance[] {
  const paid = new Map<string, number>();
  const owed = new Map<string, number>();
  for (const id of memberIds) {
    paid.set(id, 0);
    owed.set(id, 0);
  }
  const bump = (map: Map<string, number>, id: string, by: number) => {
    // An expense can reference a member who was removed from the roster later;
    // count them rather than dropping money out of the settlement.
    map.set(id, (map.get(id) ?? 0) + by);
  };

  for (const expense of expenses) {
    bump(paid, expense.paidByMemberId, expense.amount);
    for (const split of expense.splits) bump(owed, split.memberId, split.shareAmount);
  }

  const ids = new Set([...paid.keys(), ...owed.keys()]);
  return [...ids].map((memberId) => {
    const p = paid.get(memberId) ?? 0;
    const o = owed.get(memberId) ?? 0;
    return { memberId, paid: p, owed: o, net: p - o };
  });
}

/**
 * Turns balances into the shortest list of "A trả B" transfers: repeatedly match
 * the biggest debtor with the biggest creditor. That needs at most (people − 1)
 * transfers, which is the fewest possible in the general case.
 *
 * Balances that don't sum to zero (a half-entered expense) are still settled as
 * far as they go rather than throwing — the UI flags the imbalance separately.
 */
export function settle(balances: MemberBalance[]): Transfer[] {
  const creditors = balances
    .filter((b) => b.net > 0)
    .map((b) => ({ memberId: b.memberId, amount: b.net }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));
  const debtors = balances
    .filter((b) => b.net < 0)
    .map((b) => ({ memberId: b.memberId, amount: -b.net }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]!;
    const creditor = creditors[j]!;
    const amount = Math.min(debtor.amount, creditor.amount);
    if (amount > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amount,
      });
    }
    debtor.amount -= amount;
    creditor.amount -= amount;
    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }
  return transfers;
}

/** Trip total, plus a per-category breakdown for the chart and the budget bar. */
export function totalsByCategory(expenses: TripExpense[]): {
  total: number;
  byCategory: Record<string, number>;
} {
  const byCategory: Record<string, number> = {};
  let total = 0;
  for (const expense of expenses) {
    total += expense.amount;
    byCategory[expense.category] = (byCategory[expense.category] ?? 0) + expense.amount;
  }
  return { total, byCategory };
}

export type BudgetState = 'none' | 'ok' | 'near' | 'over';

/** "Gần vượt" starts at 80% — the point where it's still worth telling someone. */
export function budgetState(total: number, budget: number | null): BudgetState {
  if (budget === null || budget <= 0) return 'none';
  if (total > budget) return 'over';
  if (total >= budget * 0.8) return 'near';
  return 'ok';
}

/** A transfer that has actually been made, as recorded in trip_settlements. */
export interface SettlementRecord {
  fromMemberId: string;
  toMemberId: string;
  amount: number;
}

/**
 * Folds the transfers people have already made back into the balances, so a debt
 * that has been paid stops being shown. Paying narrows the gap: the payer's net
 * goes up, the receiver's net goes down.
 *
 * `paid` and `owed` are left alone — they report the trip's expenses, and a
 * transfer between two people is not a trip expense. Only `net` moves.
 */
export function applySettlements(
  balances: MemberBalance[],
  settlements: SettlementRecord[]
): MemberBalance[] {
  const byId = new Map<string, MemberBalance>();
  for (const balance of balances) byId.set(balance.memberId, { ...balance });
  const at = (memberId: string): MemberBalance => {
    let balance = byId.get(memberId);
    if (!balance) {
      // A transfer can name someone the expenses never touched; keep their money
      // in the picture rather than dropping it.
      balance = { memberId, paid: 0, owed: 0, net: 0 };
      byId.set(memberId, balance);
    }
    return balance;
  };

  for (const settlement of settlements) {
    if (settlement.amount <= 0) continue;
    if (settlement.fromMemberId === settlement.toMemberId) continue;
    at(settlement.fromMemberId).net += settlement.amount;
    at(settlement.toMemberId).net -= settlement.amount;
  }
  return [...byId.values()];
}

/** What is still owed after the transfers already made — what the UI lists. */
export function remainingTransfers(
  balances: MemberBalance[],
  settlements: SettlementRecord[]
): Transfer[] {
  return settle(applySettlements(balances, settlements));
}
