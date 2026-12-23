import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Trip } from '@/types';
import { TripForm } from './TripForm';

const names = ['Huế', 'Sa Pa', 'Hội An', 'Hà Nội', 'Cần Thơ', 'Đà Lạt'];
vi.mock('@/services/placesService', () => ({
  getLocationAlbums: vi.fn(async () => names.map((name) => ({ id: name, name }))),
  getVisiblePlaces: vi.fn(async () => [{ locationAlbumId: 'Đà Lạt' }]),
}));

const trip = {
  id: 't1',
  name: 'Chuyến cũ',
  destinationId: 'Huế',
  startDate: '2026-06-12',
  endDate: '2026-06-14',
  mode: 'planned',
  slots: ['noon', 'midnight'],
  budget: 3_000_000,
} as unknown as Trip;

const onSubmit = vi.fn();
beforeEach(() => onSubmit.mockClear());

describe('TripForm', () => {
  it('names a new trip after its destination and says what is missing', async () => {
    const user = userEvent.setup();
    render(<TripForm submitLabel="Tạo chuyến đi" saving={false} onSubmit={onSubmit} />);

    expect(screen.getByText(/Còn thiếu: điểm đến/)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Đà Lạt' }));
    expect(screen.getByLabelText('Tên chuyến đi')).toHaveValue('Đà Lạt');
    expect(screen.getByRole('button', { name: 'Tạo chuyến đi' })).toBeDisabled();
  });

  it('keeps a day rhythm it does not know when something else is edited', async () => {
    const user = userEvent.setup();
    render(<TripForm trip={trip} submitLabel="Lưu thay đổi" saving={false} onSubmit={onSubmit} />);

    await user.clear(screen.getByLabelText('Tên chuyến đi'));
    await user.type(screen.getByLabelText('Tên chuyến đi'), 'Tên mới');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Tên mới',
      destinationId: 'Huế',
      startDate: '2026-06-12',
      endDate: '2026-06-14',
      mode: 'planned',
      slots: ['noon', 'midnight'],
      budget: 3_000_000,
    });
  });
});
