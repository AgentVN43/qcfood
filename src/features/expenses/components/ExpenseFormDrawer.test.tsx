import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { TripExpense, TripMember } from '@/types';
import { ExpenseFormDrawer } from './ExpenseFormDrawer';

const member = (id: string, userId: string | null) =>
  ({ id, tripId: 't', userId, displayName: id, role: 'editor', createdAt: 0 }) satisfies TripMember;

const members = [member('An', 'u-an'), member('Bé Na', null), member('Bình', 'u-binh')];

const renderForm = (myUserId: string | null, expense: TripExpense | null = null) =>
  render(
    <ExpenseFormDrawer
      open
      onOpenChange={vi.fn()}
      tripId="t"
      members={members}
      myUserId={myUserId}
      expense={expense}
      onSave={vi.fn()}
    />
  );

describe('ExpenseFormDrawer payer', () => {
  it('starts on the person typing, not the first member', () => {
    renderForm('u-binh');
    expect(screen.getByLabelText('Ai trả')).toHaveValue('Bình');
  });

  it('falls back to the first member, never to one without an account', () => {
    renderForm(null);
    expect(screen.getByLabelText('Ai trả')).toHaveValue('An');
  });

  it('keeps who paid when editing', () => {
    renderForm('u-binh', {
      id: 'e1',
      tripId: 't',
      amount: 100_000,
      description: 'Lẩu',
      category: 'food',
      expenseDate: '2026-06-12',
      paidByMemberId: 'An',
      splits: [{ memberId: 'An', shareAmount: 100_000 }],
    } as unknown as TripExpense);
    expect(screen.getByLabelText('Ai trả')).toHaveValue('An');
  });
});
