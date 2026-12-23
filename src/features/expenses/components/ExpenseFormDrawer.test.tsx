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

describe('ExpenseFormDrawer staying put', () => {
  const lunch = {
    id: 'e1',
    tripId: 't',
    amount: 100_000,
    description: 'Lẩu',
    category: 'food',
    expenseDate: '2026-06-12',
    paidByMemberId: 'An',
    splits: [{ memberId: 'An', shareAmount: 100_000 }],
  } as unknown as TripExpense;
  const form = (props: Partial<Parameters<typeof ExpenseFormDrawer>[0]>) => (
    <ExpenseFormDrawer
      open
      onOpenChange={vi.fn()}
      tripId="t"
      members={members}
      myUserId="u-an"
      expense={lunch}
      onSave={vi.fn()}
      onDelete={vi.fn()}
      {...props}
    />
  );

  it('does not carry «Xoá hẳn» over to the next expense', async () => {
    const user = userEvent.setup();
    const { rerender } = render(form({}));
    await user.click(screen.getByRole('button', { name: 'Xoá' }));
    expect(screen.getByRole('button', { name: 'Xoá hẳn' })).toBeInTheDocument();
    rerender(form({ open: false }));
    rerender(form({ expense: { ...lunch, id: 'e2' } }));
    expect(screen.queryByRole('button', { name: 'Xoá hẳn' })).not.toBeInTheDocument();
  });

  it('keeps what is being typed when the trip refreshes behind it', async () => {
    const user = userEvent.setup();
    const { rerender } = render(form({}));
    await user.type(screen.getByLabelText('Nội dung chi'), ' gà');
    rerender(form({ members: [...members], expense: { ...lunch } }));
    expect(screen.getByLabelText('Nội dung chi')).toHaveValue('Lẩu gà');
  });

  it('cannot be closed while saving, and can again after a failure', async () => {
    const user = userEvent.setup();
    let fail: (error: Error) => void = () => undefined;
    const onSave = vi.fn(() => new Promise<void>((_, reject) => (fail = reject)));
    const onOpenChange = vi.fn();
    render(form({ onSave, onOpenChange }));
    await user.click(screen.getByRole('button', { name: 'Lưu khoản chi' }));
    expect(screen.getByRole('button', { name: 'Đóng' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalled();
    fail(new Error('Mất mạng.'));
    expect(await screen.findByText('Mất mạng.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
