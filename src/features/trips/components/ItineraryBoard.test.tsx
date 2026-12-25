import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { slotsOf } from '@/lib/dayRhythms';
import { datesBetween, todayIso } from '@/lib/format';
import type { TripPlaceItem } from '@/types';
import { draftPlaceFromTrip } from '../utils/placeFromTrip';
import { ItineraryBoard, type ItineraryBoardProps } from './ItineraryBoard';

const slots = slotsOf(undefined);
const saved = draftPlaceFromTrip({
  id: 'p1',
  placeName: 'Bánh căn Lệ',
  mapsUrl: 'https://maps.app.goo.gl/abc',
  lat: 11.94,
  lng: 108.43,
  categoryId: '',
  destinationId: '',
  isPublic: false,
  note: '',
  tags: [],
  mealTimes: [],
});

const item = (over: Partial<TripPlaceItem>): TripPlaceItem =>
  ({
    id: 'i1',
    tripId: 't',
    placeId: 'p1',
    status: 'planned',
    travelCategory: 'food',
    title: 'Bánh căn Lệ',
    lat: 11.94,
    lng: 108.43,
    sourceUrl: null,
    note: '',
    dayNumber: 1,
    timeSlot: null,
    sortOrder: 0,
    votes: {},
    createdAt: 0,
    ...over,
  }) as TripPlaceItem;

function renderBoard(props: Partial<ItineraryBoardProps> = {}) {
  const handlers = {
    onEdit: vi.fn().mockResolvedValue(true),
    onReturnToInbox: vi.fn(),
    onToggleReached: vi.fn(),
    onReview: vi.fn(),
    onOpenPlace: vi.fn(),
    onRemove: vi.fn(),
    onReorder: vi.fn(),
    onAdd: vi.fn(),
    onViewDay: vi.fn(),
  };
  render(
    <ItineraryBoard
      items={[item({})]}
      place={(id) => (id === 'p1' ? saved : undefined)}
      dayDates={datesBetween('2026-06-12', '2026-06-14', 60)}
      slots={slots}
      reachedIds={new Set()}
      othersAt={() => []}
      {...handlers}
      {...props}
    />
  );
  return handlers;
}

// vaul captures the pointer on press; jsdom has no such method.
beforeEach(() => {
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
});

describe('ItineraryBoard', () => {
  it('marks a stop as visited in one tap, without leaving the itinerary', async () => {
    const h = renderBoard();
    await userEvent.click(screen.getByRole('button', { name: 'Đã đến Bánh căn Lệ' }));
    expect(h.onToggleReached).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1' }));
  });

  it('edits day, buổi and note together, then follows the stop to its new day', async () => {
    const user = userEvent.setup();
    const h = renderBoard();
    await user.click(screen.getByRole('button', { name: 'Sửa Bánh căn Lệ' }));
    const sheet = within(await screen.findByRole('dialog'));

    await user.selectOptions(sheet.getByLabelText('Ngày'), '2');
    await user.selectOptions(sheet.getByLabelText('Buổi'), slots[0]!.id);
    await user.type(sheet.getByLabelText('Ghi chú'), 'đặt bàn');
    expect(h.onEdit).not.toHaveBeenCalled();
    await user.click(sheet.getByRole('button', { name: 'Lưu thay đổi' }));

    expect(h.onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1' }), {
      dayNumber: 2,
      timeSlot: slots[0]!.id,
      note: 'đặt bàn',
    });
    expect(h.onViewDay).toHaveBeenLastCalledWith(2);
  });

  it('opens the place, its listing, or sends the stop back from the sheet', async () => {
    const user = userEvent.setup();
    const h = renderBoard();
    await user.click(screen.getByRole('button', { name: 'Sửa Bánh căn Lệ' }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByRole('link', { name: 'Google Maps' })).toHaveAttribute(
      'href',
      'https://maps.app.goo.gl/abc'
    );
    await user.click(sheet.getByRole('button', { name: 'Xem địa điểm' }));
    expect(h.onOpenPlace).toHaveBeenCalledWith('p1');
    await user.click(sheet.getByRole('button', { name: 'Trả về hộp gom' }));
    expect(h.onReturnToInbox).toHaveBeenCalledOnce();
  });

  it('offers directions from the saved listing when nothing has coordinates', () => {
    renderBoard({
      items: [item({ lat: null, lng: null })],
      place: () => ({ ...saved, lat: null, lng: null }),
    });
    expect(screen.getByRole('link', { name: 'Chỉ đường tới Bánh căn Lệ' })).toHaveAttribute(
      'href',
      'https://maps.app.goo.gl/abc'
    );
  });

  it('offers a review once visited, and only for a public place', async () => {
    const open = { ...saved, isPublic: true };
    const h = renderBoard({ place: () => open, reachedIds: new Set(['i1']) });
    await userEvent.click(screen.getByRole('button', { name: 'Đánh giá Bánh căn Lệ' }));
    expect(h.onReview).toHaveBeenCalledWith(open);
    cleanup();
    renderBoard({ place: () => open });
    expect(screen.queryByRole('button', { name: /Đánh giá/ })).not.toBeInTheDocument();
    cleanup();
    renderBoard({ reachedIds: new Set(['i1']) });
    expect(screen.queryByRole('button', { name: /Đánh giá/ })).not.toBeInTheDocument();
  });

  it('checks in at a stop that is no saved place, and names who is already there', async () => {
    const h = renderBoard({
      items: [item({ placeId: null, title: 'Xe khách 7h' })],
      othersAt: () => ['An', 'Bình'],
    });
    expect(screen.getByText('An và Bình đã đến')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Đã đến Xe khách 7h' }));
    expect(h.onToggleReached).toHaveBeenCalledOnce();
  });

  it('opens on today while the trip is running', () => {
    renderBoard({
      dayDates: ['2020-01-01', todayIso()],
      items: [item({}), item({ id: 'i2', dayNumber: null })],
    });
    expect(screen.getByRole('tab', { name: /Ngày 2/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('offers to add to an empty day, and says which day is being viewed', async () => {
    const user = userEvent.setup();
    const h = renderBoard();
    // Resting on day 1 is not a choice, so nothing is assumed from it.
    expect(h.onViewDay).toHaveBeenLastCalledWith(null);
    await user.click(screen.getByRole('tab', { name: /Ngày 2/ }));
    expect(h.onViewDay).toHaveBeenLastCalledWith(2);
    await user.click(screen.getByRole('button', { name: 'Thêm địa điểm đầu tiên' }));
    expect(h.onAdd).toHaveBeenCalledWith(2);
  });

  it('removes a stop from its sheet only, and asks first', async () => {
    const user = userEvent.setup();
    const h = renderBoard();
    expect(screen.queryByRole('button', { name: /Xoá/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sửa Bánh căn Lệ' }));
    const sheet = within(await screen.findByRole('dialog'));
    await user.click(sheet.getByRole('button', { name: 'Xoá' }));
    expect(h.onRemove).not.toHaveBeenCalled();
    await user.click(sheet.getByRole('button', { name: 'Xoá hẳn' }));
    expect(h.onRemove).toHaveBeenCalledOnce();
  });

  it('reorders within a buổi only', async () => {
    const slot = slots[0]!.id;
    const h = renderBoard({
      items: [
        item({ id: 'i1', timeSlot: slot }),
        item({ id: 'i2', placeId: null, title: 'Chợ', timeSlot: slot, createdAt: 1 }),
        item({ id: 'i3', placeId: null, title: 'Hồ', timeSlot: null, createdAt: 2 }),
      ],
    });
    // Last of its buổi, even though another stop follows later in the day.
    expect(screen.queryByRole('button', { name: 'Đưa Chợ xuống sau' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Đưa Chợ lên trước' }));
    expect(h.onReorder).toHaveBeenCalledWith([
      { id: 'i2', sortOrder: -2 },
      { id: 'i1', sortOrder: -1 },
    ]);
  });

  it('keeps a stop visible when the trip got shorter than its day', () => {
    renderBoard({ items: [item({ dayNumber: 9 })] });
    expect(screen.getByRole('tab', { name: /Chưa xếp \(1\)/ })).toBeInTheDocument();
  });
});
