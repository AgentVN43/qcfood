import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/Toast';
import { draftPlaceFromTrip } from '@/features/trips/utils/placeFromTrip';
import * as checkins from '@/services/checkinsService';
import * as places from '@/services/placesService';
import { PlaceDetailPage } from './PlaceDetail';

const me = vi.hoisted(() => ({ id: 'owner' }));
const community = vi.hoisted(() => ({ reviews: [] as { rating: number }[] }));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ configured: true, user: me }) }));
vi.mock('@/services/placesService', () => ({
  getNote: async () => ({
    ...draftPlaceFromTrip({
      id: 'p1',
      placeName: 'Bánh căn Lệ',
      mapsUrl: null,
      lat: null,
      lng: null,
      categoryId: '',
      destinationId: '',
      isPublic: true,
      note: 'Đi trước 8 giờ',
      tags: [],
      mealTimes: [],
    }),
    ownerId: 'owner',
  }),
  saveMyNote: vi.fn(async (place: object, personalNote: string) => ({ ...place, personalNote })),
  getLocationAlbums: async () => [],
  getTags: async () => [],
  getCategories: async () => [],
}));
vi.mock('@/services/reviewsService', () => ({
  getReviewsByPlace: async () => community.reviews,
  getMyReview: async () => undefined,
}));
vi.mock('@/services/checkinsService', () => ({
  getCheckinCount: async () => 1,
  getMyVisitDate: async () => new Date('2026-12-20T12:00:00').getTime(),
  setMyVisitDate: vi.fn(async () => undefined),
}));
vi.mock('@/services/wishlistService', () => ({ isWanted: async () => false }));

const open = () =>
  render(
    <MemoryRouter initialEntries={['/place/p1']}>
      <ToastProvider>
        <Routes>
          <Route path="/place/:id" element={<PlaceDetailPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );

beforeEach(() => {
  me.id = 'owner';
  community.reviews = [];
});

describe('PlaceDetailPage', () => {
  it('puts your note above the community reviews, with one way to save', async () => {
    open();
    const note = await screen.findByText('Đi trước 8 giờ');
    const community = await screen.findByRole('heading', { name: 'Chưa có đánh giá cộng đồng' });
    expect(note.compareDocumentPosition(community)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole('heading', { name: 'Ghi chú của bạn' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Muốn quay lại' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /yêu thích/i })).not.toBeInTheDocument();
  });

  it('sums the community up in one card, and has one «Đã đến»', async () => {
    community.reviews = [{ rating: 100 }, { rating: 70 }];
    open();
    expect(await screen.findByText('85% muốn quay lại')).toBeInTheDocument();
    expect(screen.getByText('Từ 2 đánh giá · 1 lượt đến')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Đã đến' })).toHaveLength(1);
  });

  it('keeps edit and delete behind the menu, for those who may use them', async () => {
    open();
    const menu = await screen.findByRole('button', { name: 'Tuỳ chọn khác' });
    expect(screen.queryByRole('button', { name: 'Xoá địa điểm' })).not.toBeInTheDocument();
    await userEvent.click(menu);
    expect(await screen.findByRole('button', { name: 'Sửa thông tin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xoá địa điểm' })).toBeInTheDocument();
  });

  it('offers a visitor nothing to edit, only to report', async () => {
    me.id = 'visitor';
    open();
    expect(await screen.findByRole('button', { name: 'Báo lỗi địa điểm' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tuỳ chọn khác' })).not.toBeInTheDocument();
  });

  it('lets anyone who came write their own note, and leaves the date alone', async () => {
    me.id = 'visitor';
    open();
    expect(await screen.findByText('Ghé ngày 20/12/2026')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sửa ghi chú' }));
    const box = screen.getByLabelText('Ghi chú');
    await userEvent.clear(box);
    await userEvent.type(box, 'Gọi thêm nem');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu ghi chú' }));
    expect(await screen.findByText('Gọi thêm nem')).toBeInTheDocument();
    expect(places.saveMyNote).toHaveBeenCalledWith(expect.anything(), 'Gọi thêm nem');
    expect(checkins.setMyVisitDate).not.toHaveBeenCalled();
  });
});
