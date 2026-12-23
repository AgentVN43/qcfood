import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/components/Toast';
import { makeNote } from '@/test/helpers';
import { DashboardPage } from './Dashboard';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ configured: false, user: null }) }));
vi.mock('@/services/placesService', () => ({
  // Newest first, as the service returns them: 23 in Đà Lạt, 12 in Nha Trang.
  getVisiblePlaces: async () =>
    Array.from({ length: 35 }, (_, i) =>
      makeNote({
        id: `p${i}`,
        placeName: `Quán ${i}`,
        locationAlbumId: i < 23 ? 'd1' : 'd2',
        createdAt: 100 - i,
        updatedAt: 100 - i,
      })
    ),
  getMyNotes: async () => [],
  getLocationAlbums: async () => [
    { id: 'd1', name: 'Đà Lạt' },
    { id: 'd2', name: 'Nha Trang' },
  ],
  getCategories: async () => [],
  getTags: async () => [],
}));

const cards = () => screen.getAllByText(/^Quán \d+$/);

describe('Dashboard places', () => {
  it('shows ten at a time, and starts over for another destination', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <DashboardPage />
        </ToastProvider>
      </MemoryRouter>
    );
    await screen.findByText('Quán 0');
    expect(cards()).toHaveLength(10);
    await user.click(screen.getByRole('button', { name: 'Xem thêm 10 địa điểm' }));
    expect(cards()).toHaveLength(20);

    await user.selectOptions(screen.getByLabelText('Đang khám phá'), 'd2');
    expect(cards()).toHaveLength(10);
    await user.click(screen.getByRole('button', { name: 'Xem thêm 2 địa điểm' }));
    expect(cards()).toHaveLength(12);
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).not.toBeInTheDocument();
  });
});
