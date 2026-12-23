import { useMemo, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlaceRow } from '@/components/PlaceRow';
import { matchesQuery } from '@/lib/placeSearch';
import { placeGroup } from '@/lib/placeTypes';
import { TRAVEL_CATEGORIES, travelCategory, type TravelCategoryId } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';
import {
  hasPickerTag,
  pickerTags,
  rankPlaces,
  splitByDestination,
  wantedFirst,
} from '../utils/placePicker';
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
  /** Nothing matched: describe the place instead, starting from what was typed
   *  and the group and tag already picked. */
  onCreate: (name: string, group: TravelCategoryId | null, tagId: string | null) => void;
}

/** How many places show before "xem thêm", and how many more each time. */
const PAGE = 12;
const NOBODY: ReadonlySet<string> = new Set();
const NO_NAMES: Readonly<Record<string, string>> = {};
const TILE_CLASS =
  'flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
/** Picked instead of a tag: everything in the group. */
const ALL = 'all';

/**
 * Adding a place the app already knows: pick a group, pick a tag in it, then tap
 * a place that matches. The whole list is never poured out up front.
 *
 * Choices worth keeping:
 *  - Typing skips the questions and searches whatever level is open, so someone
 *    who knows the name is not walked through them.
 *  - A tag with nothing in it stays visible in the shared list and leads to
 *    "Thêm mới" with that tag filled in. «Đã lưu» only shows what is there.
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
  tagNames = NO_NAMES,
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
  const [tag, setTag] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const split = useMemo(() => splitByDestination(places, destinationId), [places, destinationId]);
  const pool = scope === 'all' ? places : split.here;
  // Kept under their own heading: a place saved without a destination may well be
  // in this city, and leaving it out made it look as if it had never been saved.
  const loose = useMemo(() => (scope === 'here' ? split.unplaced : []), [scope, split.unplaced]);

  const reachable = useMemo(() => [...pool, ...loose], [pool, loose]);
  const groups = useMemo(
    () =>
      TRAVEL_CATEGORIES.map((c) => ({
        ...c,
        label: c.id === 'other' ? 'Chưa phân loại' : c.label,
        count: reachable.filter((p) => placeGroup(p.categoryId) === c.id).length,
      })).filter((c) => c.count > 0 || (!mine && c.id !== 'other')),
    [reachable, mine]
  );
  const tags = useMemo(
    () =>
      group === null
        ? []
        : pickerTags(reachable, group, tagNames).filter((t) => !mine || t.count > 0),
    [reachable, group, tagNames, mine]
  );
  // From every tag, not the visible ones, so the title stays when a count drops to 0.
  const tagLabel = useMemo(
    () =>
      group === null || tag === null || tag === ALL
        ? null
        : (pickerTags(places, group, tagNames).find((t) => t.id === tag)?.label ?? null),
    [places, group, tag, tagNames]
  );
  const groupLabel =
    group === null ? null : group === 'other' ? 'Chưa phân loại' : travelCategory(group).label;

  const needle = query.trim();
  /** What is on screen: a question to answer, or the places themselves. */
  const asking =
    needle || reachable.length === 0
      ? null
      : group === null
        ? 'group'
        : tag === null && tags.length > 0
          ? 'tag'
          : null;
  const { ranked, unplaced } = useMemo(() => {
    const order = (list: readonly FoodNote[]) =>
      wantedFirst(
        rankPlaces(
          list.filter(
            (p) =>
              matchesQuery(p, needle, { tagNames: p.tags.flatMap((id) => tagNames[id] ?? []) }) &&
              (group === null || placeGroup(p.categoryId) === group) &&
              (group === null ||
                tag === null ||
                tag === ALL ||
                hasPickerTag(p, group, tag, tagNames))
          ),
          ratings
        ),
        wishlistIds
      );
    return { ranked: order(pool), unplaced: order(loose) };
  }, [pool, loose, needle, group, tag, tagNames, ratings, wishlistIds]);

  const used = useMemo(() => new Set(usedPlaceIds), [usedPlaceIds]);

  const row = (entry: RankedPlace) => {
    const { place } = entry;
    const already = used.has(place.id);
    const category = travelCategory(placeGroup(place.categoryId));
    const detail = [
      wishlistIds.has(place.id) ? 'Muốn đi' : '',
      ...(place.tags ?? []).map((id) => tagNames[id] ?? ''),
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
  const narrowed = tagLabel ?? groupLabel;

  const goBack = () => {
    setLimit(PAGE);
    if (tag !== null) setTag(null);
    else setGroup(null);
  };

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
          placeholder={
            narrowed
              ? `Tìm trong ${narrowed}`
              : scope === 'here' && destinationName
                ? `Tìm ở ${destinationName}`
                : 'Tìm địa điểm'
          }
          className="pl-9"
          onChange={(e) => {
            setLimit(PAGE);
            onQueryChange(e.target.value);
          }}
          aria-label="Tìm địa điểm"
        />
      </div>

      {groupLabel && (
        <button
          type="button"
          onClick={goBack}
          className="flex min-h-10 w-full items-center gap-2 text-left text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">Quay lại từ</span>
          <span className="truncate">{[groupLabel, tagLabel].filter(Boolean).join(' › ')}</span>
        </button>
      )}

      {asking === 'group' && (
        <div role="group" aria-label="Chọn nhóm" className="grid grid-cols-2 gap-2">
          {groups.map(({ id, label, icon: Icon, soft, text, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setLimit(PAGE);
                setGroup(id);
              }}
              className={cn(TILE_CLASS, 'min-h-16')}
            >
              <span
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                  soft,
                  text
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{label}</span>
                <span className="tabular block text-xs text-muted-foreground">{count} địa điểm</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {asking === 'tag' && (
        <div role="group" aria-label="Chọn loại" className="grid grid-cols-2 gap-2">
          {tags.map(({ id, label, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTag(id)}
              className={cn(TILE_CLASS, 'min-h-12 justify-between')}
            >
              <span className={cn('text-sm font-medium', count === 0 && 'text-muted-foreground')}>
                {label}
              </span>
              <span className="tabular shrink-0 text-xs text-muted-foreground">{count}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTag(ALL)}
            className={cn(TILE_CLASS, 'col-span-2 min-h-12 justify-between text-primary')}
          >
            <span className="text-sm font-medium">Xem tất cả {groupLabel}</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* The empty case states which one it is, so a filter that is working is
          never mistaken for one that is broken. */}
      {!asking && empty && (
        <div className="space-y-2 rounded-xl border border-dashed border-border-strong bg-surface-subtle px-3 py-3 text-xs text-muted-foreground">
          <p>
            {needle
              ? `Không thấy «${query.trim()}»${scope === 'here' && destinationId ? ` ở ${where}` : ''}.`
              : mine
                ? `Bạn chưa lưu địa điểm nào${narrowed ? ` thuộc ${narrowed}` : ''}${scope === 'here' && destinationId ? ` ở ${where}` : ''}.`
                : `Chưa có địa điểm nào${narrowed ? ` thuộc ${narrowed}` : ''}${scope === 'here' && destinationId ? ` ở ${where}` : ''}.`}
          </p>
          <Button variant="outline" size="sm" onClick={() => onCreate(query.trim(), group, tag === ALL ? null : tag)}>
            <Plus className="h-4 w-4" />
            {needle ? `Thêm mới «${query.trim()}»` : 'Thêm địa điểm mới'}
          </Button>
        </div>
      )}

      {!asking && ranked.length > 0 && <ul className="space-y-1.5">{ranked.slice(0, limit).map(row)}</ul>}
      {!asking && ranked.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE)} className={linkClass}>
          Xem thêm {Math.min(PAGE, ranked.length - limit)} địa điểm
        </button>
      )}

      {!asking && unplaced.length > 0 && (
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
