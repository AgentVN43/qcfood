import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { PlaceRow } from '@/components/PlaceRow';
import { groupByMeal, pickWishlisted, rankPlaces, splitByDestination } from '../utils/placePicker';
import type { Rating, RankedPlace } from '../utils/placePicker';
import type { FoodNote } from '@/types';

export interface SavedPlacePickerProps {
  places: readonly FoodNote[];
  /** Community revisit scores by place id, from reviewsService. */
  ratings: Readonly<Record<string, Rating>>;
  /** Dish names by tag id, for the line under each place. */
  tagNames?: Readonly<Record<string, string>>;
  /** Already in this trip — offered greyed out so the list stays predictable. */
  usedPlaceIds: readonly string[];
  destinationId: string | null;
  destinationName?: string;
  /** Place ids this person marked "Muốn đi" — shown first. */
  wishlistIds?: ReadonlySet<string>;
  /** Adds the place and closes. `mealId` is the group it was tapped in. */
  onPick: (place: FoodNote, mealId: string | null) => void;
  disabled?: boolean;
}

/** How many places a meal shows before "xem thêm". */
const PER_GROUP = 4;

/**
 * The one-tap half of adding a place to a trip: pick a place you already saved
 * and it goes straight into the trip's inbox — no form, no second screen.
 *
 * Two choices worth keeping:
 *  - Order is by how strongly a place invites a return visit, not by name or by
 *    when it was added, because the question here is "where should we eat", not
 *    "find this exact place".
 *  - When the trip's destination holds nothing, the list says so and offers the
 *    other places explicitly. It never quietly widens to every destination: a
 *    list of places from the wrong city looks identical to a broken filter.
 */
export function SavedPlacePicker({
  places,
  ratings,
  tagNames,
  usedPlaceIds,
  destinationId,
  destinationName,
  wishlistIds,
  onPick,
  disabled = false,
}: SavedPlacePickerProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'here' | 'all'>('here');
  const [expanded, setExpanded] = useState<string | null>(null);

  const split = useMemo(
    () => splitByDestination(places, destinationId),
    [places, destinationId]
  );
  const pool = scope === 'all' ? places : split.here;

  const needle = query.trim().toLowerCase();
  // Kept under their own heading: a place saved without a destination may well be
  // in this city, and leaving it out made it look as if it had never been saved.
  const unplaced = useMemo(
    () =>
      scope === 'here'
        ? rankPlaces(
            split.unplaced.filter((p) => !needle || p.placeName.toLowerCase().includes(needle)),
            ratings
          )
        : [],
    [scope, split.unplaced, needle, ratings]
  );
  const ranked = useMemo(
    () =>
      rankPlaces(
        pool.filter((p) => !needle || p.placeName.toLowerCase().includes(needle)),
        ratings
      ),
    [pool, needle, ratings]
  );
  const { groups, noMeal } = useMemo(() => groupByMeal(ranked), [ranked]);
  const wanted = useMemo(
    () => (wishlistIds ? pickWishlisted(ranked, wishlistIds) : []),
    [ranked, wishlistIds]
  );

  const used = new Set(usedPlaceIds);
  const row = (entry: RankedPlace, mealId: string | null) => {
    const already = used.has(entry.place.id);
    const dishes = (entry.place.tags ?? [])
      .map((id) => tagNames?.[id])
      .filter(Boolean)
      .join(' · ');
    return (
      <li key={`${mealId ?? 'none'}-${entry.place.id}`}>
        <PlaceRow
          place={entry.place}
          title={entry.place.placeName}
          {...(dishes ? { subtitle: dishes } : {})}
          disabled={disabled || already}
          onClick={() => onPick(entry.place, mealId)}
          trailing={
            <span className="shrink-0 text-right text-xs">
              {already ? (
                <span className="text-muted-foreground">Đã có</span>
              ) : entry.voters > 0 ? (
                <>
                  <span className="tabular font-semibold text-primary">{entry.score}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {entry.voters} người
                  </span>
                </>
              ) : entry.unrated ? (
                <span className="text-[11px] text-muted-foreground">chưa chấm</span>
              ) : (
                <>
                  <span className="tabular font-semibold text-muted-foreground">{entry.score}</span>
                  <span className="block text-[11px] text-muted-foreground">của bạn</span>
                </>
              )}
            </span>
          }
        />
      </li>
    );
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          placeholder={
            scope === 'here' && destinationName
              ? `Tìm trong quán đã lưu ở ${destinationName}`
              : 'Tìm trong quán đã lưu'
          }
          className="pl-9"
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm quán đã lưu"
        />
      </div>

      {/* The empty case states which of the three it is, so a filter that is
          working is never mistaken for one that is broken. */}
      {pool.length === 0 && (
        <p className="rounded-xl border border-dashed border-border-strong bg-surface-subtle px-3 py-3 text-xs text-muted-foreground">
          {scope === 'here'
            ? `Chưa có quán nào đã lưu ở ${destinationName ?? 'điểm đến này'}.`
            : 'Chưa lưu quán nào.'}
        </p>
      )}

      {needle !== '' ? (
        ranked.length > 0 ? (
          <ul className="space-y-1">{ranked.map((entry) => row(entry, null))}</ul>
        ) : (
          pool.length + split.unplaced.length > 0 &&
          unplaced.length === 0 && (
            <p className="text-xs text-muted-foreground">Không tìm thấy quán nào khớp.</p>
          )
        )
      ) : (
        <>
          {wanted.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Bạn muốn đi
                <span className="ml-1 font-normal normal-case text-muted-foreground">
                  ({wanted.length})
                </span>
              </p>
              <ul className="space-y-1">{wanted.map((entry) => row(entry, null))}</ul>
            </div>
          )}

          {groups.map((group) => {
            const open = expanded === group.mealId;
            const shown = open ? group.places : group.places.slice(0, PER_GROUP);
            return (
              <div key={group.mealId} className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.label}
                  <span className="ml-1 font-normal normal-case">({group.places.length})</span>
                </p>
                <ul className="space-y-1">{shown.map((entry) => row(entry, group.mealId))}</ul>
                {group.places.length > PER_GROUP && (
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : group.mealId)}
                    className="text-xs text-primary underline underline-offset-2"
                  >
                    {open ? 'Thu gọn' : `Xem thêm ${group.places.length - PER_GROUP} quán`}
                  </button>
                )}
              </div>
            );
          })}

          {noMeal.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Chưa ghi bữa
                <span className="ml-1 font-normal normal-case">({noMeal.length})</span>
              </p>
              <ul className="space-y-1">{noMeal.map((entry) => row(entry, null))}</ul>
            </div>
          )}
        </>
      )}

      {unplaced.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Chưa gán điểm đến
            <span className="ml-1 font-normal normal-case">({unplaced.length})</span>
          </p>
          <ul className="space-y-1">
            {(needle || expanded === 'unplaced' ? unplaced : unplaced.slice(0, PER_GROUP)).map(
              (entry) => row(entry, null)
            )}
          </ul>
          {!needle && unplaced.length > PER_GROUP && (
            <button
              type="button"
              onClick={() => setExpanded(expanded === 'unplaced' ? null : 'unplaced')}
              className="text-xs text-primary underline underline-offset-2"
            >
              {expanded === 'unplaced'
                ? 'Thu gọn'
                : `Xem thêm ${unplaced.length - PER_GROUP} quán`}
            </button>
          )}
        </div>
      )}

      {destinationId !== null && (split.elsewhere.length > 0 || scope === 'all') && (
        <button
          type="button"
          onClick={() => setScope(scope === 'all' ? 'here' : 'all')}
          className="text-xs text-primary underline underline-offset-2"
        >
          {scope === 'all'
            ? `Chỉ hiện quán ở ${destinationName ?? 'điểm đến này'}`
            : `Tìm ở tất cả điểm đến (${split.elsewhere.length} quán khác)`}
        </button>
      )}
    </div>
  );
}
