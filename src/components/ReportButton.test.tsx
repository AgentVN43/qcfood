import { expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '@/components/Toast';
import * as reports from '@/services/reportsService';
import { ReportButton } from './ReportButton';

vi.mock('@/services/reportsService', () => ({
  getMyOpenReport: vi.fn(async () => null),
  sendReport: vi.fn(async () => undefined),
}));

it('sends the picked reasons, and nothing until one is picked', async () => {
  render(
    <ToastProvider>
      <ReportButton placeId="p1" />
    </ToastProvider>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Báo lỗi địa điểm' }));
  const send = await screen.findByRole('button', { name: 'Gửi báo lỗi' });
  await waitFor(() => expect(send).toBeEnabled());
  await userEvent.click(send);
  expect(reports.sendReport).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: 'Đã đóng cửa' }));
  await userEvent.click(screen.getByRole('button', { name: 'Bị trùng' }));
  await userEvent.click(send);
  expect(reports.sendReport).toHaveBeenCalledWith('p1', {
    reasons: ['closed', 'duplicate'],
    note: '',
  });
});
