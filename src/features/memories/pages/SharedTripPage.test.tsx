import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { SharedTripPage } from './SharedTripPage';

const stop = (name: string, dayNumber: number | null, mapsUrl: string | null) => ({
  name,
  dayNumber,
  mapsUrl,
  timeSlot: null,
  category: 'food',
  note: '',
  lat: null,
  lng: null,
});

vi.mock('@/services/supabase', () => ({ getAuthContext: vi.fn(async () => null) }));
vi.mock('../services/shareService', () => ({
  shareUrl: (code: string) => code,
  cloneSharedTrip: vi.fn(),
  getSharedTrip: vi.fn(async () => ({
    name: 'Đà Lạt',
    startDate: '2026-06-12',
    endDate: '2026-06-13',
    mode: 'planned',
    destinationName: null,
    destinationImage: null,
    memberNames: [],
    stops: [
      stop('Chưa xếp quán', null, null),
      stop('Bún bò', 1, 'javascript:alert(1)'),
      stop('Cà phê', 2, 'https://maps.app.goo.gl/x'),
    ],
  })),
}));

describe('SharedTripPage', () => {
  it('shows one day at a time and never links to anything but the web', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SharedTripPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Bún bò')).toBeInTheDocument();
    expect(screen.queryByText('Cà phê')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Ngày 2/ }));
    expect(screen.getByText('Cà phê')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mở bản đồ/ })).toHaveAttribute(
      'href',
      'https://maps.app.goo.gl/x'
    );
    expect(screen.getByRole('tab', { name: /Chưa xếp/ })).toBeInTheDocument();
  });
});
