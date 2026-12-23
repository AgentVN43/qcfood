import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Trip } from '@/types';
import { TripListPage } from './TripList';

const trip = (id: string, startDate: string, endDate: string) =>
  ({ id, name: id, destinationId: null, startDate, endDate, placeIds: [] }) as unknown as Trip;

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ configured: true }) }));
vi.mock('@/services/placesService', () => ({ getLocationAlbums: vi.fn().mockResolvedValue([]) }));
vi.mock('@/services/tripsService', () => ({
  getMyTrips: vi.fn(async () => [
    trip('da-xong', '2020-01-01', '2020-01-03'),
    trip('sap-toi', '2999-01-01', '2999-01-03'),
  ]),
}));

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TripListPage />
    </MemoryRouter>
  );

describe('TripListPage', () => {
  it('keeps a way back into a finished trip', async () => {
    renderAt('/trips?tab=past');
    expect(await screen.findByRole('link', { name: /da-xong/ })).toHaveAttribute(
      'href',
      '/trips/da-xong'
    );
    expect(screen.queryByRole('link', { name: /sap-toi/ })).not.toBeInTheDocument();
  });

  it('opens on the trips that are not over', async () => {
    renderAt('/trips');
    expect(await screen.findByRole('link', { name: /sap-toi/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /da-xong/ })).not.toBeInTheDocument();
  });
});
