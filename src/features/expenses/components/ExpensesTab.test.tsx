import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TripExpense, TripMember } from '@/types';
import { splitEvenly } from '../utils/splitCalculator';
import { ExpensesTab, type PendingExpense } from './ExpensesTab';

const member = (id: string) =>
  ({ id, tripId: 't', userId: id, displayName: id, role: 'editor', createdAt: 0 }) satisfies TripMember;

const expense = (id: string, category: string, amount: number, among: string[]) =>
  ({
    id,
    tripId: 't',
    amount,
    description: id,
    category,
    expenseDate: '2026-06-12',
    paidByMemberId: 'An',
    splits: splitEvenly(amount, among),
  }) as unknown as TripExpense;

function renderTab(
  names: string[],
  expenses: TripExpense[],
  budget: number | null = null,
  pending: PendingExpense[] = []
) {
  const handlers = {
    onSettle: vi.fn(),
    onMembers: vi.fn(),
    onFill: vi.fn(),
    onNoExpense: vi.fn(),
  };
  render(
    <ExpensesTab
      expenses={expenses}
      members={names.map(member)}
      budget={budget}
      dayCount={3}
      settlements={[]}
      pending={pending}
      onAdd={vi.fn()}
      onEdit={vi.fn()}
      onUndoSettlement={vi.fn()}
      {...handlers}
    />
  );
  return handlers;
}

describe('ExpensesTab', () => {
  it('puts who owes whom ahead of the breakdown', async () => {
    const names = ['An', 'Bình'];
    const h = renderTab(names, [expense('Lẩu', 'food', 200_000, names)]);
    const headings = screen.getAllByRole('heading').map((el) => el.textContent);
    expect(headings.slice(0, 2)).toEqual(['Ai trả ai bao nhiêu', 'Các khoản đã chi (1)']);

    await userEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã trả' }));
    expect(h.onSettle).toHaveBeenCalledWith({
      fromMemberId: 'Bình',
      toMemberId: 'An',
      amount: 100_000,
    });
    await userEvent.click(screen.getByRole('button', { name: '2 người' }));
    expect(h.onMembers).toHaveBeenCalledOnce();
  });

  it('lists places reached without an amount, even before the first expense', async () => {
    const stop = { id: 'i1', name: 'Phở Hiếu', category: 'food', date: '2026-06-12' };
    const h = renderTab(['An'], [], null, [stop]);
    expect(screen.getByRole('heading', { name: 'Đã đến, chưa nhập tiền (1)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Nhập số tiền cho Phở Hiếu' }));
    expect(h.onFill).toHaveBeenCalledWith(stop);
    await userEvent.click(screen.getByRole('button', { name: 'Bỏ qua Phở Hiếu' }));
    expect(h.onNoExpense).toHaveBeenCalledWith(stop);
  });

  it('shows each group as a share of the total', () => {
    renderTab(['An'], [
      expense('Lẩu', 'food', 300_000, ['An']),
      expense('Taxi', 'transport', 100_000, ['An']),
    ]);
    expect(screen.getByText(/75%/)).toBeInTheDocument();
    expect(screen.getByText(/25%/)).toBeInTheDocument();
  });

  it('says nothing about settling when travelling alone', () => {
    renderTab(['An'], [expense('Lẩu', 'food', 300_000, ['An'])]);
    expect(screen.queryByText('Ai trả ai bao nhiêu')).not.toBeInTheDocument();
  });

  it('opens with length, budget left and spent, also before any expense', () => {
    renderTab(['An'], [expense('Lẩu', 'food', 1_250_000, ['An'])], 1_000_000);
    expect(screen.getByText('3N2Đ')).toBeInTheDocument();
    expect(screen.getByText('Vượt ngân sách').nextSibling).toHaveTextContent('250k');
    expect(screen.getByText('Đã chi').nextSibling).toHaveTextContent('1,25tr');

    renderTab([], []);
    expect(screen.getByText('Chưa đặt')).toBeInTheDocument();
  });
});
