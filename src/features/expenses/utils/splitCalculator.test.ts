import { describe, expect, it } from 'vitest';
import type { TripExpense } from '@/types';
import {
  applySettlements,
  budgetState,
  computeBalances,
  remainingTransfers,
  settle,
  splitEvenly,
  splitsAreBalanced,
  totalsByCategory,
} from './splitCalculator';

function expense(partial: Partial<TripExpense> & Pick<TripExpense, 'amount' | 'paidByMemberId' | 'splits'>): TripExpense {
  return {
    id: 'e1',
    tripId: 't1',
    description: '',
    category: 'food',
    expenseDate: '2026-01-10',
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  };
}

describe('splitEvenly', () => {
  it('divides a clean amount equally', () => {
    expect(splitEvenly(90_000, ['a', 'b', 'c'])).toEqual([
      { memberId: 'a', shareAmount: 30_000 },
      { memberId: 'b', shareAmount: 30_000 },
      { memberId: 'c', shareAmount: 30_000 },
    ]);
  });

  it('hands the leftover dong to the first members, losing nothing', () => {
    const splits = splitEvenly(100_000, ['a', 'b', 'c']);
    expect(splits.map((s) => s.shareAmount)).toEqual([33_334, 33_333, 33_333]);
    expect(splits.reduce((n, s) => n + s.shareAmount, 0)).toBe(100_000);
  });

  it('gives everything to a single member', () => {
    expect(splitEvenly(7, ['a'])).toEqual([{ memberId: 'a', shareAmount: 7 }]);
  });

  it('splits an amount smaller than the headcount', () => {
    const splits = splitEvenly(2, ['a', 'b', 'c']);
    expect(splits.map((s) => s.shareAmount)).toEqual([1, 1, 0]);
    expect(splits.reduce((n, s) => n + s.shareAmount, 0)).toBe(2);
  });

  it('returns nothing when nobody is selected', () => {
    expect(splitEvenly(100, [])).toEqual([]);
  });
});

describe('splitsAreBalanced', () => {
  it('accepts shares that sum to the amount', () => {
    expect(
      splitsAreBalanced(expense({ amount: 100, paidByMemberId: 'a', splits: splitEvenly(100, ['a', 'b']) }))
    ).toBe(true);
  });

  it('rejects shares that do not', () => {
    expect(
      splitsAreBalanced(
        expense({ amount: 100, paidByMemberId: 'a', splits: [{ memberId: 'a', shareAmount: 40 }] })
      )
    ).toBe(false);
  });
});

describe('computeBalances', () => {
  it('nets what each member paid against what they owe', () => {
    const expenses = [
      expense({ id: 'e1', amount: 300_000, paidByMemberId: 'a', splits: splitEvenly(300_000, ['a', 'b', 'c']) }),
      expense({ id: 'e2', amount: 90_000, paidByMemberId: 'b', splits: splitEvenly(90_000, ['a', 'b', 'c']) }),
    ];
    const balances = computeBalances(expenses, ['a', 'b', 'c']);
    const byId = Object.fromEntries(balances.map((b) => [b.memberId, b]));
    expect(byId.a).toMatchObject({ paid: 300_000, owed: 130_000, net: 170_000 });
    expect(byId.b).toMatchObject({ paid: 90_000, owed: 130_000, net: -40_000 });
    expect(byId.c).toMatchObject({ paid: 0, owed: 130_000, net: -130_000 });
  });

  it('always sums to zero', () => {
    const expenses = [
      expense({ id: 'e1', amount: 100_000, paidByMemberId: 'a', splits: splitEvenly(100_000, ['a', 'b', 'c']) }),
      expense({ id: 'e2', amount: 55_555, paidByMemberId: 'c', splits: splitEvenly(55_555, ['b', 'c']) }),
    ];
    const total = computeBalances(expenses, ['a', 'b', 'c']).reduce((n, b) => n + b.net, 0);
    expect(total).toBe(0);
  });

  it('lists members with no activity at zero', () => {
    expect(computeBalances([], ['a', 'b'])).toEqual([
      { memberId: 'a', paid: 0, owed: 0, net: 0 },
      { memberId: 'b', paid: 0, owed: 0, net: 0 },
    ]);
  });

  it('still counts a member who was removed from the roster', () => {
    const expenses = [
      expense({ amount: 100_000, paidByMemberId: 'ghost', splits: splitEvenly(100_000, ['a', 'b']) }),
    ];
    const balances = computeBalances(expenses, ['a', 'b']);
    expect(balances.find((b) => b.memberId === 'ghost')?.net).toBe(100_000);
    expect(balances.reduce((n, b) => n + b.net, 0)).toBe(0);
  });
});

describe('settle', () => {
  it('produces no transfer when everyone is square', () => {
    expect(settle(computeBalances([], ['a', 'b']))).toEqual([]);
  });

  it('settles one debtor against one creditor', () => {
    const expenses = [
      expense({ amount: 100_000, paidByMemberId: 'a', splits: splitEvenly(100_000, ['a', 'b']) }),
    ];
    expect(settle(computeBalances(expenses, ['a', 'b']))).toEqual([
      { fromMemberId: 'b', toMemberId: 'a', amount: 50_000 },
    ]);
  });

  it('needs at most one transfer fewer than the headcount', () => {
    const expenses = [
      expense({ id: 'e1', amount: 300_000, paidByMemberId: 'a', splits: splitEvenly(300_000, ['a', 'b', 'c']) }),
      expense({ id: 'e2', amount: 90_000, paidByMemberId: 'b', splits: splitEvenly(90_000, ['a', 'b', 'c']) }),
    ];
    const transfers = settle(computeBalances(expenses, ['a', 'b', 'c']));
    expect(transfers.length).toBeLessThanOrEqual(2);
    expect(transfers).toEqual([
      { fromMemberId: 'c', toMemberId: 'a', amount: 130_000 },
      { fromMemberId: 'b', toMemberId: 'a', amount: 40_000 },
    ]);
  });

  it('clears every balance it is given', () => {
    const expenses = [
      expense({ id: 'e1', amount: 240_000, paidByMemberId: 'a', splits: splitEvenly(240_000, ['a', 'b', 'c', 'd']) }),
      expense({ id: 'e2', amount: 100_000, paidByMemberId: 'd', splits: splitEvenly(100_000, ['b', 'c']) }),
      expense({ id: 'e3', amount: 33_333, paidByMemberId: 'c', splits: splitEvenly(33_333, ['a', 'b', 'c', 'd']) }),
    ];
    const balances = computeBalances(expenses, ['a', 'b', 'c', 'd']);
    const moved = new Map(balances.map((b) => [b.memberId, b.net]));
    for (const t of settle(balances)) {
      moved.set(t.fromMemberId, (moved.get(t.fromMemberId) ?? 0) + t.amount);
      moved.set(t.toMemberId, (moved.get(t.toMemberId) ?? 0) - t.amount);
    }
    expect([...moved.values()].every((v) => v === 0)).toBe(true);
  });

  it('settles as far as it can when the balances do not sum to zero', () => {
    const transfers = settle([
      { memberId: 'a', paid: 100, owed: 0, net: 100 },
      { memberId: 'b', paid: 0, owed: 60, net: -60 },
    ]);
    expect(transfers).toEqual([{ fromMemberId: 'b', toMemberId: 'a', amount: 60 }]);
  });
});

describe('totalsByCategory', () => {
  it('adds up the trip and each group', () => {
    const expenses = [
      expense({ id: 'e1', amount: 100_000, category: 'food', paidByMemberId: 'a', splits: [] }),
      expense({ id: 'e2', amount: 50_000, category: 'food', paidByMemberId: 'a', splits: [] }),
      expense({ id: 'e3', amount: 200_000, category: 'stay', paidByMemberId: 'a', splits: [] }),
    ];
    expect(totalsByCategory(expenses)).toEqual({
      total: 350_000,
      byCategory: { food: 150_000, stay: 200_000 },
    });
  });

  it('reports zero for an empty trip', () => {
    expect(totalsByCategory([])).toEqual({ total: 0, byCategory: {} });
  });
});

describe('budgetState', () => {
  it('says nothing when no budget is set', () => {
    expect(budgetState(500_000, null)).toBe('none');
    expect(budgetState(500_000, 0)).toBe('none');
  });

  it('warns from 80% and flags going over', () => {
    expect(budgetState(700_000, 1_000_000)).toBe('ok');
    expect(budgetState(800_000, 1_000_000)).toBe('near');
    expect(budgetState(1_000_000, 1_000_000)).toBe('near');
    expect(budgetState(1_000_001, 1_000_000)).toBe('over');
  });
});

describe('applySettlements', () => {
  const base = [
    { memberId: 'a', paid: 300_000, owed: 150_000, net: 150_000 },
    { memberId: 'b', paid: 0, owed: 150_000, net: -150_000 },
  ];

  it('clears a debt that has been paid in full', () => {
    const after = applySettlements(base, [
      { fromMemberId: 'b', toMemberId: 'a', amount: 150_000 },
    ]);
    expect(after.find((x) => x.memberId === 'a')?.net).toBe(0);
    expect(after.find((x) => x.memberId === 'b')?.net).toBe(0);
    expect(remainingTransfers(base, [{ fromMemberId: 'b', toMemberId: 'a', amount: 150_000 }])).toEqual(
      []
    );
  });

  it('leaves the rest owing after a part payment', () => {
    const transfers = remainingTransfers(base, [
      { fromMemberId: 'b', toMemberId: 'a', amount: 50_000 },
    ]);
    expect(transfers).toEqual([{ fromMemberId: 'b', toMemberId: 'a', amount: 100_000 }]);
  });

  it('flips the direction when someone overpays', () => {
    const transfers = remainingTransfers(base, [
      { fromMemberId: 'b', toMemberId: 'a', amount: 200_000 },
    ]);
    expect(transfers).toEqual([{ fromMemberId: 'a', toMemberId: 'b', amount: 50_000 }]);
  });

  it('does not touch paid and owed — a transfer is not a trip expense', () => {
    const after = applySettlements(base, [
      { fromMemberId: 'b', toMemberId: 'a', amount: 150_000 },
    ]);
    expect(after.find((x) => x.memberId === 'a')?.paid).toBe(300_000);
    expect(after.find((x) => x.memberId === 'b')?.owed).toBe(150_000);
  });

  it('ignores nonsense rows instead of skewing the totals', () => {
    const after = applySettlements(base, [
      { fromMemberId: 'b', toMemberId: 'a', amount: 0 },
      { fromMemberId: 'b', toMemberId: 'a', amount: -50_000 },
      { fromMemberId: 'a', toMemberId: 'a', amount: 90_000 },
    ]);
    expect(after.find((x) => x.memberId === 'a')?.net).toBe(150_000);
    expect(after.find((x) => x.memberId === 'b')?.net).toBe(-150_000);
  });

  it('keeps a payer the expenses never mentioned', () => {
    const after = applySettlements(base, [
      { fromMemberId: 'c', toMemberId: 'a', amount: 20_000 },
    ]);
    expect(after.find((x) => x.memberId === 'c')?.net).toBe(20_000);
    // Money is never created or destroyed by a transfer.
    expect(after.reduce((sum, x) => sum + x.net, 0)).toBe(0);
  });

  it('does not change anything when nobody has paid yet', () => {
    expect(applySettlements(base, [])).toEqual(base);
  });
});
