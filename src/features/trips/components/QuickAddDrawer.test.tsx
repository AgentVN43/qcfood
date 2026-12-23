import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as db from '@/db/database';
import { slotsOf } from '@/lib/dayRhythms';
import { resetDb } from '@/test/helpers';
import { draftPlaceFromTrip } from '../utils/placeFromTrip';
import { QuickAddDrawer, type QuickAddDrawerProps } from './QuickAddDrawer';

function renderDrawer(props: Partial<QuickAddDrawerProps> = {}) {
  const onAdd = vi.fn().mockResolvedValue(undefined);
  render(
    <QuickAddDrawer
      open
      onOpenChange={vi.fn()}
      tripId="trip-1"
      savedPlaces={[]}
      mineIds={new Set()}
      day={null}
      onDayChange={vi.fn()}
      dayCount={3}
      direct={false}
      destinationId="loc-ha-noi"
      destinationName="Hà Nội"
      slots={slotsOf(undefined)}
      usedPlaceIds={[]}
      onAdd={onAdd}
      {...props}
    />
  );
  return { onAdd };
}

beforeEach(async () => {
  await resetDb();
});

describe('QuickAddDrawer', () => {
  it('saves a new food place with the same fields /add would', async () => {
    const user = userEvent.setup();
    const { onAdd } = renderDrawer();

    await user.click(screen.getByRole('button', { name: 'Thêm mới' }));
    await user.type(screen.getByLabelText(/Tên quán/), 'Cà phê Giảng');
    await screen.findByRole('option', { name: 'Cafe' });
    await user.selectOptions(screen.getByLabelText('Phân loại'), 'cat-cafe');
    // The trip already knows its city, so it is filled in rather than asked.
    expect(screen.getByLabelText('Điểm đến')).toHaveValue('loc-ha-noi');

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    await user.click(screen.getByRole('button', { name: 'Ăn sáng' }));
    await user.click(screen.getByRole('button', { name: 'Thêm vào hộp gom' }));

    const [saved] = await db.getAllNotes();
    expect(saved).toMatchObject({
      placeName: 'Cà phê Giảng',
      categoryId: 'cat-cafe',
      locationAlbumId: 'loc-ha-noi',
      isPublic: false,
    });
    expect(saved?.mealTimes).toHaveLength(1);
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ placeId: saved?.id, travelCategory: 'food' })
    );
  });

  it('finishes a journey leg on one step and saves no place', async () => {
    const user = userEvent.setup();
    const { onAdd } = renderDrawer();

    await user.click(screen.getByRole('button', { name: 'Thêm mới' }));
    await user.click(screen.getByRole('button', { name: 'Di chuyển' }));
    await user.type(screen.getByLabelText(/Tên địa điểm/), 'Xe khách 7h');
    await user.click(screen.getByRole('button', { name: 'Thêm vào hộp gom' }));

    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ placeId: null, travelCategory: 'transport' })
    );
    expect(await db.getAllNotes()).toHaveLength(0);
  });

  it('does not file a hotel as a place to eat', async () => {
    const user = userEvent.setup();
    renderDrawer();

    await user.click(screen.getByRole('button', { name: 'Thêm mới' }));
    await user.click(screen.getByRole('button', { name: 'Lưu trú' }));
    await user.selectOptions(screen.getByLabelText('Phân loại'), 'type-stay-hotel');
    await user.type(screen.getByLabelText(/Tên địa điểm/), 'Khách sạn A');
    await user.click(screen.getByRole('button', { name: 'Thêm vào hộp gom' }));

    expect((await db.getAllNotes())[0]).toMatchObject({ categoryId: 'type-stay-hotel' });
  });

  it('keeps one copy of the place when the first try fails', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockRejectedValueOnce(new Error('Mất mạng')).mockResolvedValue(undefined);
    renderDrawer({ onAdd });

    await user.click(screen.getByRole('button', { name: 'Thêm mới' }));
    await user.click(screen.getByRole('button', { name: 'Hoạt động' }));
    await user.type(screen.getByLabelText(/Tên địa điểm/), 'Hồ Gươm');
    await user.click(screen.getByRole('button', { name: 'Thêm vào hộp gom' }));
    await screen.findByText('Mất mạng');
    await user.click(screen.getByRole('button', { name: 'Thêm vào hộp gom' }));

    expect(onAdd).toHaveBeenCalledTimes(2);
    expect(await db.getAllNotes()).toHaveLength(1);
  });

  it('shows a place saved without a destination, under its own heading', () => {
    renderDrawer({
      savedPlaces: [
        draftPlaceFromTrip({ placeName: 'Quán có nơi', destinationId: 'loc-ha-noi' }),
        draftPlaceFromTrip({ placeName: 'Quán chưa gán' }),
        draftPlaceFromTrip({ placeName: 'Quán Sài Gòn', destinationId: 'loc-tphcm' }),
      ],
    });

    expect(screen.getByText(/Chưa gán điểm đến/)).toBeInTheDocument();
    expect(screen.getByText('Quán chưa gán')).toBeInTheDocument();
    expect(screen.queryByText('Quán Sài Gòn')).not.toBeInTheDocument();
  });

  const cafe = draftPlaceFromTrip({
    placeName: 'Tiệm Cafe',
    destinationId: 'loc-ha-noi',
    categoryId: 'cat-cafe',
    mealTimes: ['breakfast', 'lunch', 'snack'],
  });
  const hotel = draftPlaceFromTrip({
    placeName: 'Khách sạn B',
    destinationId: 'loc-ha-noi',
    categoryId: 'type-stay-hotel',
  });

  it('adds several places without closing, each listed once under its own group', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { onAdd } = renderDrawer({ savedPlaces: [cafe, hotel], onOpenChange });

    await user.click(screen.getByRole('button', { name: /^Tiệm Cafe/ }));
    await user.click(screen.getByRole('button', { name: /^Khách sạn B/ }));

    expect(onAdd.mock.calls.map(([input]) => input.travelCategory)).toEqual(['food', 'stay']);
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Xong · đã thêm 2' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('keeps other people\'s places out of «Đã lưu» and narrows by group', async () => {
    const user = userEvent.setup();
    renderDrawer({ savedPlaces: [cafe, hotel], mineIds: new Set([hotel.id]) });

    await user.click(screen.getByRole('button', { name: 'Ăn uống' }));
    expect(screen.queryByText('Khách sạn B')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đã lưu (1)' }));
    expect(screen.getByText('Khách sạn B')).toBeInTheDocument();
    expect(screen.queryByText('Tiệm Cafe')).not.toBeInTheDocument();
  });

  it('turns a search with no result into a new place with that name', async () => {
    const user = userEvent.setup();
    renderDrawer({ savedPlaces: [cafe] });

    await user.type(screen.getByLabelText('Tìm địa điểm'), 'Phở Thìn');
    await user.click(screen.getByRole('button', { name: /Thêm mới «Phở Thìn»/ }));
    expect(screen.getByLabelText(/Tên quán/)).toHaveValue('Phở Thìn');
  });
});
