import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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
    onMove: vi.fn(),
    onUnschedule: vi.fn(),
    onReturnToInbox: vi.fn(),
    onToggleVisited: vi.fn(),
    onOpenPlace: vi.fn(),
  };
  render(
    <ItineraryBoard
      items={[item({})]}
      place={(id) => (id === 'p1' ? saved : undefined)}
      dayDates={datesBetween('2026-06-12', '2026-06-14', 60)}
      slots={slots}
      visitedPlaceIds={new Set()}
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
    expect(h.onToggleVisited).toHaveBeenCalledWith(saved);
  });

  it('opens a stop to move it, read it or send it back', async () => {
    const user = userEvent.setup();
    const h = renderBoard();
    await user.click(screen.getByRole('button', { name: /^Bánh căn Lệ/ }));
    const sheet = within(await screen.findByRole('dialog'));

    expect(sheet.getByRole('link', { name: 'Google Maps' })).toHaveAttribute(
      'href',
      'https://maps.app.goo.gl/abc'
    );
    await user.click(sheet.getByRole('button', { name: 'Ngày 2' }));
    expect(h.onMove).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1' }), 2, null);
    await user.click(sheet.getByRole('button', { name: 'Xem chi tiết' }));
    expect(h.onOpenPlace).toHaveBeenCalledWith('p1');
    await user.click(sheet.getByRole('button', { name: 'Trả về hộp gom' }));
    expect(h.onReturnToInbox).toHaveBeenCalledOnce();
  });

  it('offers no visit button for something that is not a saved place', () => {
    renderBoard({ items: [item({ placeId: null, title: 'Xe khách 7h' })] });
    expect(screen.queryByRole('button', { name: /Đã đến/ })).not.toBeInTheDocument();
  });

  it('opens on today while the trip is running', () => {
    renderBoard({
      dayDates: ['2020-01-01', todayIso()],
      items: [item({}), item({ id: 'i2', dayNumber: null })],
    });
    expect(screen.getByRole('tab', { name: /Ngày 2/ })).toHaveAttribute('aria-selected', 'true');
  });
});
