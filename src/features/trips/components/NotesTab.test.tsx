import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '@/components/Toast';
import { clearNoteDrafts, readNoteDraft } from '@/lib/noteDraft';
import { NotesTab } from './NotesTab';

const tab = (notes: string, onSave = vi.fn(async () => undefined)) => (
  <ToastProvider>
    <NotesTab tripId="t1" notes={notes} readOnly={false} onSave={onSave} />
  </ToastProvider>
);

beforeEach(clearNoteDrafts);

describe('NotesTab', () => {
  it('keeps what was typed when the trip is left, until it is saved', async () => {
    const user = userEvent.setup();
    const { unmount } = render(tab('Mang áo ấm'));
    await user.type(screen.getByLabelText('Ghi chú chung'), ', ô');
    unmount();

    const onSave = vi.fn(async () => undefined);
    render(tab('Mang áo ấm', onSave));
    expect(screen.getByLabelText('Ghi chú chung')).toHaveValue('Mang áo ấm, ô');
    await user.click(screen.getByRole('button', { name: 'Lưu ghi chú' }));
    expect(onSave).toHaveBeenCalledWith('Mang áo ấm, ô');
    expect(readNoteDraft('t1')).toBeNull();
  });

  it('warns before replacing what someone else wrote meanwhile', async () => {
    const user = userEvent.setup();
    const { rerender } = render(tab('Mang áo ấm'));
    await user.type(screen.getByLabelText('Ghi chú chung'), ', ô');
    expect(screen.queryByText(/Người khác vừa sửa/)).not.toBeInTheDocument();
    rerender(tab('Đặt bàn 7h'));
    expect(screen.getByText(/Người khác vừa sửa/)).toBeInTheDocument();
    expect(screen.getByText('Đặt bàn 7h')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Bỏ thay đổi' }));
    expect(screen.getByLabelText('Ghi chú chung')).toHaveValue('Đặt bàn 7h');
  });
});
