import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/Toast';
import * as expenses from '@/features/expenses/services/expensesService';
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import type { FoodNote, Review, Trip, TripPlaceItem } from '@/types';
import { TripHubPage } from './TripHub';

const place: FoodNote = {
  id: 'p1',
  mapsUrl: 'https://maps.app.goo.gl/abc',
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
};
const visited = vi.hoisted(() => new Set<string>());

vi.mock('@/services/tripsService', () => ({
  getTrip: async () =>
    ({ id: 't', ownerId: 'me', name: 'Đà Lạt', startDate: '2026-06-12', endDate: '2026-06-13' }) as Trip,
}));
vi.mock('../services/tripPlacesService', () => ({
  getTripPlaces: async () => [
    {
      id: 'i1',
      tripId: 't',
      placeId: 'p1',
      status: 'planned',
      travelCategory: 'food',
      title: '',
      lat: null,
      lng: null,
      sourceUrl: null,
      note: '',
      dayNumber: 1,
      timeSlot: null,
      sortOrder: 0,
      votes: {},
      createdAt: 0,
    } as unknown as TripPlaceItem,
  ],
}));
const arrived = vi.hoisted(() => new Map<string, number>());
vi.mock('../services/tripVisitsService', () => ({
  getTripVisits: async () =>
    [...arrived].map(([tripPlaceId, createdAt]) => ({
      tripPlaceId,
      userId: 'me',
      skipped: false,
      createdAt,
    })),
  markArrived: async (id: string) => void arrived.set(id, 1),
  markSkipped: vi.fn(async () => undefined),
  clearVisit: async (id: string) => void arrived.delete(id),
  onTripVisitsChanged: () => () => undefined,
}));
vi.mock('@/services/supabase', async (original) => ({
  ...(await original<typeof import('@/services/supabase')>()),
  getAuthContext: async () => ({ userId: 'me' }),
}));
vi.mock('../services/tripMembersService', () => ({
  getTripMembers: async () => [
    { id: 'm1', tripId: 't', userId: 'me', displayName: 'An', role: 'owner', createdAt: 0 },
  ],
}));
vi.mock('@/features/expenses/services/expensesService', () => ({
  getTripExpenses: async () => [],
  saveExpense: vi.fn(async () => 'e1'),
}));
vi.mock('@/features/expenses/services/settlementsService', () => ({
  getTripSettlements: async () => [],
}));
vi.mock('@/features/memories/services/memoriesService', () => ({
  getTripMemories: async () => [],
}));
vi.mock('@/services/wishlistService', () => ({ getMyWishlistIds: async () => new Set() }));
vi.mock('@/services/placesService', () => ({
  getPlacesSharedInTrips: async () => [],
  getVisiblePlaces: vi.fn(),
  getLocationAlbums: async () => [],
  getTags: async () => [],
  getCategories: async () => [],
}));
vi.mock('@/services/checkinsService', () => ({
  getMyCheckins: async () => [...visited].map((placeId) => ({ placeId, createdAt: 1 })),
  checkIn: async (id: string) => void visited.add(id),
  unCheckIn: async (id: string) => void visited.delete(id),
}));
vi.mock('@/services/reviewsService', () => ({
  getRatingSummaries: async () => ({}),
  getMyReview: vi.fn(),
  getRatingsBy: vi.fn(async () => []),
  saveReview: vi.fn(async () => undefined),
}));

const open = () =>
  render(
    <MemoryRouter initialEntries={['/trips/t']}>
      <ToastProvider>
        <Routes>
          <Route path="/trips/:id" element={<TripHubPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );

/** The snapshot paints first with its buttons off; wait for the live trip. */
const visitButton = async () => {
  const button = await screen.findByRole('button', { name: 'Đã đến Bánh căn Lệ' });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
};

beforeEach(() => {
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
  visited.clear();
  arrived.clear();
  vi.mocked(places.getVisiblePlaces).mockResolvedValue([place]);
  vi.mocked(reviews.getMyReview).mockReset().mockResolvedValue(undefined);
  vi.mocked(reviews.saveReview).mockClear();
});

describe('TripHub check-in', () => {
  it('asks for a review right after a check-in, and sends it from the trip', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await visitButton());
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText('Đánh giá địa điểm')).toBeInTheDocument();
    await user.click(sheet.getByRole('button', { name: 'Có quay lại' }));
    await user.click(sheet.getByRole('button', { name: 'Gửi đánh giá' }));
    await waitFor(() =>
      expect(reviews.saveReview).toHaveBeenCalledWith(
        expect.objectContaining({ placeId: 'p1', rating: 50 })
      )
    );
  });

  it('does not ask again about a place already reviewed, and edits that review', async () => {
    vi.mocked(reviews.getMyReview).mockResolvedValue({
      id: 'r1',
      placeId: 'p1',
      rating: 70,
      comment: 'Giòn',
      images: [],
    } as unknown as Review);
    const user = userEvent.setup();
    open();
    await user.click(await visitButton());
    const button = await screen.findByRole('button', { name: 'Đánh giá Bánh căn Lệ' });
    await waitFor(() => expect(reviews.getMyReview).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(button);
    expect(await screen.findByLabelText('Nhận xét')).toHaveValue('Giòn');
  });

  it('never opens an empty form when the earlier review could not be read', async () => {
    arrived.set('i1', 1);
    vi.mocked(reviews.getMyReview).mockRejectedValue(new Error('mạng'));
    const user = userEvent.setup();
    open();
    await visitButton();
    await user.click(screen.getByRole('button', { name: 'Đánh giá Bánh căn Lệ' }));
    expect(await screen.findByText(/Không mở được đánh giá/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps a private place to a plain check-in', async () => {
    vi.mocked(places.getVisiblePlaces).mockResolvedValue([{ ...place, isPublic: false }]);
    const user = userEvent.setup();
    open();
    await user.click(await visitButton());
    expect(await screen.findByText(/Điểm này chờ bạn nhập tiền/)).toBeInTheDocument();
    expect(reviews.getMyReview).not.toHaveBeenCalled();
  });

  it('puts the stop in «Chi tiêu», filled in but for the amount', async () => {
    arrived.set('i1', new Date('2026-06-12T12:00:00').getTime());
    const user = userEvent.setup();
    open();
    await visitButton();
    await user.click(screen.getByRole('link', { name: /Chi tiêu.*1 điểm chưa nhập tiền/ }));
    await user.click(await screen.findByRole('button', { name: 'Nhập số tiền cho Bánh căn Lệ' }));
    expect(await screen.findByLabelText('Nội dung chi')).toHaveValue('Bánh căn Lệ');
    await user.type(screen.getByLabelText(/Số tiền/), '90000');
    await user.click(screen.getByRole('button', { name: 'Lưu khoản chi' }));
    await waitFor(() =>
      expect(expenses.saveExpense).toHaveBeenCalledWith(
        expect.objectContaining({
          tripPlaceId: 'i1',
          amount: 90_000,
          category: 'food',
          expenseDate: '2026-06-12',
        })
      )
    );
  });

  it('undoes only what the tap recorded, not a visit from before the trip', async () => {
    visited.add('p1');
    arrived.set('i1', 5);
    const user = userEvent.setup();
    open();
    await user.click(await visitButton());
    await waitFor(() => expect(arrived.size).toBe(0));
    expect(visited.has('p1')).toBe(true);
  });
});

describe('TripHub summary', () => {
  it('leads from a finished trip to what is still open, and answers it there', async () => {
    const user = userEvent.setup();
    open();
    await visitButton();
    await user.click(screen.getByRole('link', { name: /Chuyến đã xong.*Còn 1 việc/ }));
    expect(screen.getByRole('heading', { name: 'Tổng kết' })).toBeInTheDocument();
    expect(screen.getByText('1 điểm chưa rõ có đi không')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Đã đến Bánh căn Lệ' }));
    expect(await screen.findByText('1/1 điểm')).toBeInTheDocument();
    // Ticking off a list is no moment for a form; the review waits in the list.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 điểm chưa nhập tiền' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đánh giá Bánh căn Lệ' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('can be left again in a browser where scrolling answers with a promise', async () => {
    const scroll = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation((() => Promise.resolve()) as unknown as typeof window.scrollTo);
    arrived.set('i1', new Date('2026-06-12T12:00:00').getTime());
    const user = userEvent.setup();
    open();
    await visitButton();
    await user.click(screen.getByRole('link', { name: /Chuyến đã xong/ }));
    await user.click(screen.getByRole('link', { name: '1 điểm chưa nhập tiền' }));
    expect(await screen.findByRole('link', { name: /Lịch trình/ })).toBeInTheDocument();
    scroll.mockRestore();
  });
});
