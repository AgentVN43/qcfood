import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '@/components/Toast';
import { todayIso } from '@/lib/format';
import * as checkins from '@/services/checkinsService';
import * as tripVisits from '../services/tripVisitsService';
import { VisitReminder } from './VisitReminder';

const dates = vi.hoisted(() => ({ start: '', end: '' }));

vi.mock('@/services/supabase', () => ({ getAuthContext: async () => ({ userId: 'me' }) }));
vi.mock('@/services/tripsService', () => ({
  getMyTrips: async () => [{ id: 't', startDate: dates.start, endDate: dates.end }],
}));
vi.mock('@/services/checkinsService', () => ({
  getMyCheckins: async () => [],
  checkIn: vi.fn(async () => undefined),
}));
vi.mock('../services/tripMembersService', () => ({
  getTripMembers: async () => [
    { id: 'm1', userId: 'me', displayName: 'Tôi' },
    { id: 'm2', userId: 'an', displayName: 'An' },
  ],
}));
vi.mock('../services/tripPlacesService', () => ({
  getTripPlaces: async () =>
    ['Phở Hiếu', 'Hồ Xuân Hương'].map((title, i) => ({
      id: `i${i}`,
      placeId: `p${i}`,
      title,
      status: 'planned',
      travelCategory: 'food',
      dayNumber: 1,
    })),
}));
vi.mock('../services/tripVisitsService', () => ({
  getTripVisits: async () =>
    [0, 1].map((i) => ({ tripPlaceId: `i${i}`, userId: 'an', skipped: false, createdAt: 10 - i })),
  markArrived: vi.fn(async () => undefined),
  markSkipped: vi.fn(async () => undefined),
  onTripVisitsChanged: () => () => undefined,
}));

const open = () =>
  render(
    <ToastProvider>
      <VisitReminder />
    </ToastProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  dates.start = dates.end = todayIso();
});

describe('VisitReminder', () => {
  it('asks about each stop in turn and records the answer', async () => {
    const user = userEvent.setup();
    open();
    expect(await screen.findByText('Phở Hiếu')).toBeInTheDocument();
    expect(screen.getByText(/còn 1 nơi khác/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mình đã đến' }));
    expect(tripVisits.markArrived).toHaveBeenCalledWith('i0');
    expect(checkins.checkIn).toHaveBeenCalledWith('p0');

    expect(await screen.findByText('Hồ Xuân Hương')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mình không đi' }));
    expect(tripVisits.markSkipped).toHaveBeenCalledWith('i1');
    expect(checkins.checkIn).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByLabelText('Nhắc check-in')).not.toBeInTheDocument());
  });

  it('comes back after being put off, when the app is opened again', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Để sau' }));
    expect(screen.queryByText('Phở Hiếu')).not.toBeInTheDocument();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText('Phở Hiếu')).toBeInTheDocument();
  });

  it('says nothing about a trip that is long over', async () => {
    dates.start = dates.end = '2020-01-01';
    open();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByLabelText('Nhắc check-in')).not.toBeInTheDocument();
  });
});
