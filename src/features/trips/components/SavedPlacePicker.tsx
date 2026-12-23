import { useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlaceRow } from '@/components/PlaceRow';
import { placeGroup } from '@/lib/placeTypes';
import { TRAVEL_CATEGORIES, travelCategory, type TravelCategoryId } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';
import { rankPlaces, splitByDestination, wantedFirst } from '../utils/placePicker';
import type { Rating, RankedPlace } from '../utils/placePicker';
import type { FoodNote } from '@/types';

export interface SavedPlacePickerProps {
  places: readonly FoodNote[];
  /** Showing the person's own places rather than everyone's; changes the wording. */
  mine: boolean;
  /** Held by the sheet, so a search survives switching tabs. */
  query: string;
  onQueryChange: (query: string) => void;
  /** Community revisit scores by place id, from reviewsService. */
  ratings: Readonly<Record<string, Rating>>;
  /** Dish names by tag id, for the line under each place. */
  tagNames?: Readonly<Record<string, string>>;
  /** Already there — shown as added so the list stays predictable. */
  usedPlaceIds: readonly string[];
  /** Being written right now. */
  addingIds: ReadonlySet<string>;
  destinationId: string | null;
  destinationName?: string;
  /** Place ids this person marked "Muốn đi" — shown first. */
  wishlistIds?: ReadonlySet<string>;
  onPick: (place: FoodNote) => void;
  /** Nothing matched: describe the place instead, starting from what was typed. */
  onCreate: (name: string) => void;
}

/** How many places show before "xem thêm", and how many more each time. */
const PAGE = 12;
const NOBODY: ReadonlySet<string> = new Set();

/**
 * The one-tap half of adding a place to a trip: tap a row and it is added.
 *
 * Two choices worth keeping:
 *  - Order is "Muốn đi" first, then how strongly a place invites a return visit,
 *    because the question here is "where should we go", not "find this exact place".
 *  - When the trip's destination holds nothing, the list says so and offers the
 *    other places explicitly. It never quietly widens to every destination: a
 *    list of places from the wrong city looks identical to a broken filter.
 */
export function SavedPlacePicker({
  places,
  mine,
  query,
  onQueryChange,
  ratings,
  tagNames,
  usedPlaceIds,
  addingIds,
  destinationId,
  destinationName,
  wishlistIds = NOBODY,
  onPick,
  onCreate,
}: SavedPlacePickerProps) {
  const [scope, setScope] = useState<'here' | 'all'>('here');
  const [group, setGroup] = useState<TravelCategoryId | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const split = useMemo(() => splitByDestination(places, destinationId), [places, destinationId]);
  const pool = scope === 'all' ? places : split.here;
  // Kept under their own heading: a place saved without a destination may well be
  // in this city, and leaving it out made it look as if it had never been saved.
  const loose = useMemo(() => (scope === 'here' ? split.unplaced : []), [scope, split.unplaced]);

  /** Only groups that would show something. */
  const groups = useMemo(() => {
    const present = new Set([...pool, ...loose].map((p) => placeGroup(p.categoryId)));
    return TRAVEL_CATEGORIES.filter((c) => present.has(c.id));
  }, [pool, loose]);
  // Changing scope can take the chosen group away; an invisible filter must not stay on.
  const activeGroup = groups.some((g) => g.id === group) ? group : null;

  const needle = query.trim().toLowerCase();
  const { ranked, unplaced } = useMemo(() => {
    const order = (list: readonly FoodNote[]) =>
      wantedFirst(
        rankPlaces(
          list.filter(
            (p) =>
              (!needle || p.placeName.toLowerCase().includes(needle)) &&
              (activeGroup === null || placeGroup(p.categoryId) === activeGroup)
          ),
          ratings
        ),
        wishlistIds
      );
    return { ranked: order(pool), unplaced: order(loose) };
  }, [pool, loose, needle, activeGroup, ratings, wishlistIds]);

  const used = useMemo(() => new Set(usedPlaceIds), [usedPlaceIds]);

  const row = (entry: RankedPlace) => {
    const { place } = entry;
    const already = used.has(place.id);
    const category = travelCategory(placeGroup(place.categoryId));
    const detail = [
      wishlistIds.has(place.id) ? 'Muốn đi' : '',
      ...(place.tags ?? []).map((id) => tagNames?.[id] ?? ''),
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <li key={place.id}>
        <PlaceRow
          place={place}
          title={place.placeName}
          {...(detail ? { subtitle: detail } : {})}
          fallbackIcon={category.icon}
          fallbackClassName={cn(category.soft, category.text)}
          disabled={already || addingIds.has(place.id)}
          onClick={() => onPick(place)}
          trailing={
            <span className="flex shrink-0 items-center gap-2 text-xs">
              {!entry.unrated && (
                <span className="tabular text-muted-foreground">{Math.round(entry.score)}%</span>
              )}
              <span
                className={cn(
                  'inline-flex h-8 items-center gap-1 rounded-full px-2.5 font-semibold',
                  already ? 'text-success' : 'bg-primary-soft text-primary'
                )}
              >
                {already ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {already ? 'Đã thêm' : 'Thêm'}
              </span>
            </span>
          }
        />
      </li>
    );
  };

  const where = destinationName ?? 'điểm đến này';
  const empty = ranked.length === 0 && unplaced.length === 0;
  const linkClass = 'min-h-10 text-xs text-primary underline underline-offset-2';

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          placeholder={scope === 'here' && destinationName ? `Tìm ở ${destinationName}` : 'Tìm địa điểm'}
          className="pl-9"
          onChange={(e) => {
            setLimit(PAGE);
            onQueryChange(e.target.value);
          }}
          aria-label="Tìm địa điểm"
        />
      </div>

      {groups.length > 1 && (
        <div role="group" aria-label="Lọc theo nhóm" className="flex gap-1.5 overflow-x-auto pb-1">
          {[{ id: null, label: 'Tất cả' }, ...groups].map(({ id, label }) => (
            <button
              key={id ?? 'all'}
              type="button"
              aria-pressed={activeGroup === id}
              onClick={() => {
                setLimit(PAGE);
                setGroup(id);
              }}
              className={cn(
                'h-9 shrink-0 rounded-full border px-3 text-xs font-medium',
                activeGroup === id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-muted-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* The empty case states which one it is, so a filter that is working is
          never mistaken for one that is broken. */}
      {empty && (
        <div className="space-y-2 rounded-xl border border-dashed border-border-strong bg-surface-subtle px-3 py-3 text-xs text-muted-foreground">
          <p>
            {needle
              ? `Không thấy «${query.trim()}»${scope === 'here' && destinationId ? ` ở ${where}` : ''}.`
              : mine
                ? `Bạn chưa lưu địa điểm nào${scope === 'here' && destinationId ? ` ở ${where}` : ''}.`
                : `Chưa có địa điểm nào${scope === 'here' && destinationId ? ` ở ${where}` : ''}.`}
          </p>
          <Button variant="outline" size="sm" onClick={() => onCreate(query.trim())}>
            <Plus className="h-4 w-4" />
            {needle ? `Thêm mới «${query.trim()}»` : 'Thêm địa điểm mới'}
          </Button>
        </div>
      )}

      {ranked.length > 0 && <ul className="space-y-1.5">{ranked.slice(0, limit).map(row)}</ul>}
      {ranked.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE)} className={linkClass}>
          Xem thêm {Math.min(PAGE, ranked.length - limit)} địa điểm
        </button>
      )}

      {unplaced.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">
            Chưa gán điểm đến ({unplaced.length})
          </p>
          <ul className="space-y-1.5">{unplaced.slice(0, limit).map(row)}</ul>
          {ranked.length <= limit && unplaced.length > limit && (
            <button type="button" onClick={() => setLimit(limit + PAGE)} className={linkClass}>
              Xem thêm {Math.min(PAGE, unplaced.length - limit)} địa điểm
            </button>
          )}
        </div>
      )}

      {destinationId !== null && (split.elsewhere.length > 0 || scope === 'all') && (
        <button
          type="button"
          onClick={() => {
            setLimit(PAGE);
            setScope(scope === 'all' ? 'here' : 'all');
          }}
          className={linkClass}
        >
          {scope === 'all'
            ? `Chỉ hiện ở ${where}`
            : `Tìm ở tất cả điểm đến (${split.elsewhere.length} nơi khác)`}
        </button>
      )}
    </div>
  );
}
