import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { slotsOf } from '@/lib/dayRhythms';
import type { TripMember, TripPlaceItem, VoteValue } from '@/types';
import { ItineraryTab } from './ItineraryTab';

const item = (id: string, status: 'inbox' | 'planned', votes: Record<string, VoteValue> = {}) =>
  ({
    id,
    tripId: 't',
    placeId: null,
    status,
    travelCategory: 'food',
    title: id,
    lat: null,
    lng: null,
    sourceUrl: null,
    note: '',
    dayNumber: status === 'planned' ? 1 : null,
    timeSlot: null,
    sortOrder: 0,
    votes,
    createdAt: 0,
  }) as unknown as TripPlaceItem;

const members = ['a', 'b', 'c'].map(
  (u) => ({ id: u, tripId: 't', userId: u, displayName: u, role: 'editor', createdAt: 0 }) satisfies TripMember
);

const element = (items: TripPlaceItem[], started: boolean) => {
  const noop = vi.fn();
  return (
    <ItineraryTab
      items={items}
      savedPlaces={[]}
      dayDates={['2026-06-12']}
      started={started}
      members={members}
      slots={slotsOf(undefined)}
      myUserId="a"
      isOwner
      onAdd={noop}
      onVote={noop}
      onConfirm={noop}
      onConfirmAgreed={noop}
      onReturnToInbox={noop}
      visitedPlaceIds={new Set()}
      onToggleVisited={noop}
      onOpenPlace={noop}
      onRemove={noop}
      onSaveNote={noop}
      onReorder={noop}
      onMove={noop}
      onAutoRoute={noop}
    />
  );
};

const agreed = item('Bún bò', 'inbox', { a: 'yes', b: 'yes' });
const undecided = item('Lẩu gà', 'inbox');
const planned = item('Cà phê', 'planned');

describe('ItineraryTab inbox', () => {
  it('folds to one summary line once the trip has begun, and opens on tap', async () => {
    render(element([agreed, undecided, planned], true));
    const bar = screen.getByRole('button', { name: /Hộp gom \(2\).*1 điểm đã đồng ý/ });
    expect(bar).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Lẩu gà')).not.toBeInTheDocument();

    await userEvent.click(bar);
    expect(screen.getByText('Lẩu gà')).toBeInTheDocument();
  });

  it('stays open while planning', () => {
    render(element([undecided, planned], false));
    expect(screen.getByText('Lẩu gà')).toBeInTheDocument();
  });

  it('does not fold under someone who has just confirmed the first place', () => {
    const { rerender } = render(element([agreed, undecided], true));
    expect(screen.getByText('Lẩu gà')).toBeInTheDocument();
    rerender(element([{ ...agreed, status: 'planned', dayNumber: 1 }, undecided], true));
    expect(screen.getByText('Lẩu gà')).toBeInTheDocument();
  });
});
