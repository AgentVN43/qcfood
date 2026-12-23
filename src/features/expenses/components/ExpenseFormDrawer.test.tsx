import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TripExpense, TripMember } from '@/types';
import { ExpenseFormDrawer } from './ExpenseFormDrawer';

const member = (id: string, userId: string | null) =>
  ({ id, tripId: 't', userId, displayName: id, role: 'editor', createdAt: 0 }) satisfies TripMember;

const members = [member('An', 'u-an'), member('Bé Na', null), member('Bình', 'u-binh')];

const renderForm = (
  myUserId: string | null,
  expense: TripExpense | null = null,
  onSave = vi.fn().mockResolvedValue(undefined)
) =>
  render(
    <ExpenseFormDrawer
      open
      onOpenChange={vi.fn()}
      tripId="t"
      members={members}
      myUserId={myUserId}
      expense={expense}
      onSave={onSave}
    />
  );

describe('ExpenseFormDrawer payer', () => {
  it('starts on the person typing, not the first member', () => {
    renderForm('u-binh');
    expect(screen.getByLabelText('Ai trả tiền?')).toHaveValue('Bình');
  });

  it('falls back to the first member, never to one without an account', () => {
    renderForm(null);
    expect(screen.getByLabelText('Ai trả tiền?')).toHaveValue('An');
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
    expect(screen.getByLabelText('Ai trả tiền?')).toHaveValue('An');
  });
});

describe('ExpenseFormDrawer', () => {
  it('saves what was typed, split among the people left ticked', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderForm('u-an', null, onSave);

    await user.type(screen.getByLabelText('Nội dung chi'), 'Taxi');
    await user.type(screen.getByLabelText(/Số tiền/), '100000');
    await user.selectOptions(screen.getByLabelText('Danh mục'), 'transport');
    await user.click(screen.getByRole('button', { name: 'Bé Na' }));
    expect(screen.getByText(/Chia đều 2 người/)).toHaveTextContent('50.000');
    await user.click(screen.getByRole('button', { name: 'Lưu khoản chi' }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 100_000,
        description: 'Taxi',
        category: 'transport',
        paidByMemberId: 'An',
        splits: [
          { memberId: 'An', shareAmount: 50_000 },
          { memberId: 'Bình', shareAmount: 50_000 },
        ],
      })
    );
  });

  it('says what is missing instead of saving', async () => {
    const onSave = vi.fn();
    renderForm('u-an', null, onSave);
    await userEvent.click(screen.getByRole('button', { name: 'Lưu khoản chi' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Nhập số tiền');
    expect(onSave).not.toHaveBeenCalled();
  });
});
