import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/components/Toast';
import * as places from '@/services/placesService';
import * as tripPlaces from '@/features/trips/services/tripPlacesService';
import * as wishlist from '@/services/wishlistService';
import type { FoodNote } from '@/types';
import { SavedPage } from './Saved';

const place = (partial: Partial<FoodNote>): FoodNote => ({
  id: 'p1',
  mapsUrl: null,
  placeName: 'Bánh căn Lệ',
  categoryId: '',
  locationAlbumId: 'd1',
  status: 'not_visited',
  personalNote: '',
  revisitScore: null,
  images: [],
  mealTimes: [],
  tags: [],
  isPublic: true,
  createdAt: 1,
  updatedAt: 1,
  ...partial,
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ configured: true, user: { id: 'me' } }),
}));
vi.mock('@/services/placesService', () => ({
  getVisiblePlaces: vi.fn(),
  getMyNotes: async () => [],
  getLocationAlbums: async () => [
    { id: 'd1', name: 'Đà Lạt' },
    { id: 'd2', name: 'Nha Trang' },
  ],
  getCategories: async () => [],
  getTags: async () => [{ id: 't1', name: 'Hải sản' }],
}));
vi.mock('@/services/wishlistService', () => ({
  getMyWishlistIds: async () => new Set(['p1', 'p2', 'gone']),
  addToWishlist: vi.fn(async () => undefined),
  removeFromWishlist: vi.fn(async () => undefined),
}));
vi.mock('@/services/checkinsService', () => ({
  getMyCheckins: async () => [
    { placeId: 'p3', createdAt: new Date('2026-12-20T12:00:00').getTime() },
  ],
}));
vi.mock('@/services/reviewsService', () => ({ getRatingSummaries: async () => ({}) }));
vi.mock('@/services/tripsService', () => ({
  getMyTrips: async () => [
    { id: 'trip', name: 'Đà Lạt cuối tuần', startDate: '2999-01-01', endDate: '2999-01-03' },
  ],
}));
vi.mock('@/features/trips/services/tripPlacesService', () => ({
  getTripIdsWithPlace: async () => new Set(),
  addTripPlace: vi.fn(async () => undefined),
}));

const open = (url = '/saved') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <SavedPage />
      </ToastProvider>
    </MemoryRouter>
  );

describe('SavedPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(places.getVisiblePlaces).mockResolvedValue([
      place({}),
      place({ id: 'p2', placeName: 'Ốc Nha Trang', locationAlbumId: 'd2', tags: ['t1'] }),
      place({ id: 'p3', placeName: 'Phở Hiếu', personalNote: 'Đi sớm kẻo hết' }),
    ]);
  });

  it('counts both lists, leaving out a saved place that can no longer be seen', async () => {
    open();
    expect(await screen.findByRole('link', { name: /Muốn đi \(2\)/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đã đến \(1\)/ })).toBeInTheDocument();
    expect(screen.getByText('Hải sản')).toBeInTheDocument();
  });

  it('narrows the list to one destination', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Nha Trang' }));
    expect(screen.getByRole('button', { name: 'Ốc Nha Trang' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bánh căn Lệ' })).not.toBeInTheDocument();
  });

  it('un-saves in place and lets the same button undo it', async () => {
    const user = userEvent.setup();
    open();
    const mark = await screen.findByRole('button', { name: 'Muốn đi: Bánh căn Lệ' });
    await user.click(mark);
    expect(wishlist.removeFromWishlist).toHaveBeenCalledWith('p1');
    expect(await screen.findByRole('link', { name: /Muốn đi \(1\)/ })).toBeInTheDocument();
    await user.click(mark);
    expect(wishlist.addToWishlist).toHaveBeenCalledWith('p1');
  });

  it('sends a place to the shared inbox of a trip', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Thêm Bánh căn Lệ vào chuyến' }));
    await user.click(await screen.findByRole('button', { name: /Đà Lạt cuối tuần/ }));
    await waitFor(() =>
      expect(tripPlaces.addTripPlace).toHaveBeenCalledWith(
        expect.objectContaining({ tripId: 'trip', placeId: 'p1', status: 'inbox' })
      )
    );
  });

  it('shows the note and date of a visit', async () => {
    open('/saved?tab=visited');
    const card = await screen.findByRole('button', { name: /Phở Hiếu/ });
    expect(card).toHaveTextContent('Đi sớm kẻo hết');
    expect(card).toHaveTextContent('Đà Lạt ·');
    expect(screen.queryByText('Bánh căn Lệ')).not.toBeInTheDocument();
  });

  it('says so when the lists cannot be loaded', async () => {
    vi.mocked(places.getVisiblePlaces).mockRejectedValue(new Error('offline'));
    open();
    expect(await screen.findByText('Không tải được danh sách đã lưu')).toBeInTheDocument();
  });
});
