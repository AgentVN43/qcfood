import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Footprints,
  Map as MapIcon,
  Navigation,
  Plus,
  Star,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { travelCategory } from '@/lib/travelCategories';
import { shortDate, todayIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { emptySlots, slotIndex, slotLabel, type DaySlot } from '@/lib/dayRhythms';
import { DayPills } from '@/components/DayPills';
import { EmptyState } from '@/components/EmptyState';
import { PlaceThumb } from '@/components/PlaceThumb';
import type { FoodNote, TripPlaceItem } from '@/types';
import { dayRouteUrl, directionsUrl, openMapsUrl, routeLengthKm } from '../utils/directions';
import { distanceKm } from '../utils/geoCluster';
import { reorder } from '../utils/reorder';
import { joinNames } from '../utils/tripVisits';
import { ItineraryItemDrawer, type StopChange } from './ItineraryItemDrawer';

export interface ItineraryBoardProps {
  items: TripPlaceItem[];
  /** Resolves the saved place behind an item, so the row can show its photo
   *  too. The item's own title is the fallback when nothing is saved. */
  place: (placeId: string) => FoodNote | undefined;
  /** ISO date of each day, index 0 = day 1. */
  dayDates: string[];
  /** The trip's own day slots, in order. */
  slots: readonly DaySlot[];
  /** False when it could not be saved, so the sheet stays open. */
  onEdit: (item: TripPlaceItem, change: StopChange) => Promise<boolean>;
  /** Back to the inbox with its votes, so a confirmed plan can be redone. */
  onReturnToInbox: (item: TripPlaceItem) => void;
  onRemove: (item: TripPlaceItem) => void;
  onReorder: (changes: { id: string; sortOrder: number }[]) => void;
  /** Adds something to this day. */
  onAdd: (dayNumber: number) => void;
  /** The day someone chose to look at, or today mid-trip; null until then. */
  onViewDay?: (dayNumber: number | null) => void;
  /** Stops (item ids) this person has reached on this trip. */
  reachedIds: ReadonlySet<string>;
  onToggleReached: (item: TripPlaceItem) => void;
  /** Trip-mates who have reached a stop. */
  othersAt: (itemId: string) => string[];
  /** Opens the review sheet here, without leaving the trip. */
  onReview: (place: FoodNote) => void;
  onOpenPlace: (placeId: string) => void;
  /** Offline: the plan reads, but the day and slot cannot be changed. */
  readOnly?: boolean;
}

/** Deleting is not among them: next to «xuống» it was one slip away. It is in
 *  the sheet a tap on the card opens. */
const ACTION =
  'flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground-soft disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/** What people do at the place itself, named in words: the same three, in the
 *  same order, as on the place's own page. */
const STREET =
  'flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-subtle px-1.5 text-xs font-semibold text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/**
 * The agreed places laid out day by day, as SCR-09 of the prototype: day pills,
 * then one card per stop — buổi and order on top, the place, then directions,
 * «Đã đến» and the review — with
 * the distance between them. Tapping the place opens the edit sheet. Moving is a
 * button, not a drag: dragging on a phone fights the page scroll and gives
 * keyboard and screen-reader users nothing.
 */
export function ItineraryBoard({
  items,
  place,
  dayDates,
  slots,
  onEdit,
  onReturnToInbox,
  onRemove,
  onReorder,
  onAdd,
  onViewDay,
  reachedIds,
  onToggleReached,
  othersAt,
  onReview,
  onOpenPlace,
  readOnly = false,
}: ItineraryBoardProps) {
  const dayCount = Math.max(1, dayDates.length);
  const unscheduled = items.filter(
    // A trip that got shorter leaves stops on days that no longer exist; they
    // belong here, not nowhere.
    (i) => i.dayNumber == null || i.dayNumber > dayCount
  );

  const days = useMemo(
    () =>
      Array.from({ length: dayCount }, (_, index) => {
        const dayNumber = index + 1;
        const ofDay = items.filter((i) => i.dayNumber === dayNumber);
        const ordered = [...ofDay].sort((a, b) => {
          const sa = slotIndex(a.timeSlot, slots);
          const sb = slotIndex(b.timeSlot, slots);
          return sa - sb || a.sortOrder - b.sortOrder || a.createdAt - b.createdAt;
        });
        const stops = ordered.map((i) =>
          i.lat != null && i.lng != null ? { lat: i.lat, lng: i.lng } : null
        );
        const route = dayRouteUrl(stops);
        return {
          dayNumber,
          date: dayDates[index],
          ordered,
          route,
          free: emptySlots(ordered, slots),
          km: routeLengthKm(stops, distanceKm),
        };
      }),
    [items, dayCount, dayDates, slots]
  );

  const placeOf = (item: TripPlaceItem) => (item.placeId ? place(item.placeId) : undefined);

  const nameOf = (item: TripPlaceItem) =>
    placeOf(item)?.placeName || item.title || travelCategory(item.travelCategory).label;

  const pointOf = (item: TripPlaceItem) =>
    item.lat != null && item.lng != null ? { lat: item.lat, lng: item.lng } : null;

  /** The stop whose sheet is open, by id so it follows a refetch. */
  const [openId, setOpenId] = useState<string | null>(null);
  const openItem = items.find((i) => i.id === openId) ?? null;
  const openPlace = openItem ? placeOf(openItem) : undefined;

  const card = (item: TripPlaceItem) => {
    const category = travelCategory(item.travelCategory);
    const saved = placeOf(item);
    const savedPoint =
      saved?.lat != null && saved.lng != null ? { lat: saved.lat, lng: saved.lng } : null;
    const point = pointOf(item) ?? savedPoint;
    const visited = reachedIds.has(item.id);
    const others = othersAt(item.id);
    const name = nameOf(item);
    // Like the place's page: without coordinates the saved listing still has
    // its own directions button.
    const directionsHref =
      (point && directionsUrl(point)) ?? openMapsUrl(saved?.mapsUrl, item.sourceUrl, savedPoint);
    // Moving never crosses into another buổi, so only those neighbours count.
    const siblings = (days.find((d) => d.dayNumber === item.dayNumber)?.ordered ?? []).filter(
      (i) => slotIndex(i.timeSlot, slots) === slotIndex(item.timeSlot, slots)
    );
    const position = siblings.findIndex((i) => i.id === item.id);

    return (
      <div className="rounded-2xl border border-border/70 bg-surface p-3 shadow-card">
        <div className="mb-2 flex items-center justify-between gap-1.5">
          <span className="min-w-0 truncate rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary">
            {slotLabel(item.timeSlot) || 'Chưa rõ buổi'}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {position > 0 && (
              <button
                type="button"
                disabled={readOnly}
                aria-label={`Đưa ${name} lên trước`}
                onClick={() => onReorder(reorder(siblings, item.id, -1))}
                className={ACTION}
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {position >= 0 && position < siblings.length - 1 && (
              <button
                type="button"
                disabled={readOnly}
                aria-label={`Đưa ${name} xuống sau`}
                onClick={() => onReorder(reorder(siblings, item.id, 1))}
                className={ACTION}
              >
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          aria-label={`Sửa ${name}`}
          onClick={() => setOpenId(item.id)}
          className="flex w-full gap-2.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <PlaceThumb
            place={saved}
            fallbackIcon={category.icon}
            fallbackClassName={cn(category.soft, category.text)}
            className="h-14 w-14"
          />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-bold">{name}</span>
            <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
              <category.icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {category.label}
            </span>
            {others.length > 0 && (
              <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-success">
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {joinNames(others)} đã đến
              </span>
            )}
            {item.note && (
              <span className="mt-1.5 block break-words rounded-lg border-l-[3px] border-primary bg-surface-subtle px-2.5 py-1.5 text-xs text-foreground-soft">
                {item.note}
              </span>
            )}
          </span>
        </button>

        <div className="mt-2.5 grid auto-cols-fr grid-flow-col gap-1.5">
          {directionsHref && (
            <a
              href={directionsHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Chỉ đường tới ${name}`}
              className={STREET}
            >
              <Navigation className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Chỉ đường
            </a>
          )}
          <button
            type="button"
            disabled={readOnly}
            aria-pressed={visited}
            aria-label={`Đã đến ${name}`}
            onClick={() => onToggleReached(item)}
            className={cn(STREET, visited && 'border-success bg-success-soft text-success')}
          >
            {visited ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Footprints className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            )}
            Đã đến
          </button>
          {/* Reviews are for everyone, so only a public place takes them. */}
          {saved?.isPublic && visited && (
            <button
              type="button"
              disabled={readOnly}
              aria-label={`Đánh giá ${name}`}
              onClick={() => onReview(saved)}
              className={STREET}
            >
              <Star className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Đánh giá
            </button>
          )}
        </div>
      </div>
    );
  };

  /**
   * Which day is on screen. Tabs, not a long page: three days stacked meant
   * scrolling past day 1 to reach day 3, and no way to see a day whole.
   * 0 = the "chưa xếp" pile, which only exists while something is unplaced.
   * Mid-trip it opens on today: that is the day being looked up on the street.
   */
  const [activeDay, setActiveDay] = useState(() => {
    const today = dayDates.indexOf(todayIso()) + 1;
    return today > 0 ? today : unscheduled.length > 0 ? 0 : 1;
  });

  /** Whether the day on screen was chosen. Resting on day 1 by default says
   *  nothing about where the next place should go. */
  const [chosen, setChosen] = useState(() => dayDates.includes(todayIso()));
  const viewed = chosen && activeDay > 0 ? activeDay : null;
  useEffect(() => {
    onViewDay?.(viewed);
    return () => onViewDay?.(null);
  }, [viewed, onViewDay]);

  const choose = (day: number) => {
    setActiveDay(day);
    setChosen(true);
  };

  // A trip can get shorter, and a day that no longer exists must not stay
  // selected with nothing under it.
  useEffect(() => {
    setActiveDay((current) => {
      if (current === 0) return unscheduled.length > 0 ? 0 : 1;
      return Math.min(current, dayCount);
    });
  }, [dayCount, unscheduled.length]);

  const shown = days.find((d) => d.dayNumber === activeDay);

  return (
    <div className="space-y-3">
      <DayPills
        value={activeDay}
        onChange={choose}
        items={[
          ...(unscheduled.length > 0
            ? [{ day: 0, label: 'Chưa xếp', count: unscheduled.length }]
            : []),
          ...days.map(({ dayNumber, date, ordered }) => ({
            day: dayNumber,
            label: `Ngày ${dayNumber}`,
            count: ordered.length,
            ...(date ? { sub: shortDate(date) } : {}),
          })),
        ]}
      />

      {activeDay === 0 ? (
        <section className="space-y-2">
          <p className="text-xs text-muted-foreground">Chạm vào một điểm để chọn ngày và buổi.</p>
          <ul className="space-y-2">
            {unscheduled.map((item) => (
              <li key={item.id}>{card(item)}</li>
            ))}
          </ul>
        </section>
      ) : (
        shown &&
        (shown.ordered.length === 0 ? (
          <EmptyState
            icon={MapIcon}
            title={`Ngày ${shown.dayNumber} đang trống`}
            description="Thêm địa điểm hoặc chốt từ Hộp gom để bắt đầu xếp lịch."
            action={
              <Button disabled={readOnly} onClick={() => onAdd(shown.dayNumber)}>
                <Plus className="h-4 w-4" />
                Thêm địa điểm đầu tiên
              </Button>
            }
          />
        ) : (
          <section>
            <ol>
              {shown.ordered.map((item, index) => {
                const from = index > 0 ? pointOf(shown.ordered[index - 1]!) : null;
                const to = pointOf(item);
                return (
                  <Fragment key={item.id}>
                    {index > 0 && (
                      <li className="tabular ml-4 flex min-h-6 items-center gap-1.5 border-l-2 border-dashed border-border-strong py-1 pl-5 text-xs font-medium text-muted-foreground">
                        {from && to && (
                          <>
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />~
                            {distanceKm(from, to).toFixed(1)} km
                          </>
                        )}
                      </li>
                    )}
                    <li>{card(item)}</li>
                  </Fragment>
                );
              })}
            </ol>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
              {shown.route.url && (
                // A link, not a Button: our button has no asChild (no Radix
                // Slot), and "open directions" must behave like a real link.
                <a
                  href={shown.route.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3 font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                  Chỉ đường cả ngày
                  {shown.km > 0 && <span className="tabular">· ~{shown.km.toFixed(1)} km</span>}
                </a>
              )}
              {shown.route.droppedStops > 0 && (
                <span className="text-warning">
                  Google chỉ nhận 9 điểm dừng — bỏ qua {shown.route.droppedStops} điểm cuối.
                </span>
              )}
              {shown.free.length > 0 && (
                <span>Còn trống: {shown.free.map((slot) => slot.label).join(' · ')}</span>
              )}
            </div>
          </section>
        ))
      )}

      <ItineraryItemDrawer
        item={openItem}
        name={openItem ? nameOf(openItem) : ''}
        onClose={() => setOpenId(null)}
        dayCount={dayCount}
        slots={slots}
        // The link saved on the place first: coordinates only open a pin.
        mapsHref={
          openItem ? openMapsUrl(openPlace?.mapsUrl, openItem.sourceUrl, pointOf(openItem)) : null
        }
        onSave={async (change) => {
          if (!openItem || !(await onEdit(openItem, change))) return;
          setOpenId(null);
          // Follow the stop, so a move never looks like it vanished.
          if (change.dayNumber !== openItem.dayNumber) choose(change.dayNumber ?? 0);
        }}
        onReturnToInbox={() => {
          if (openItem) onReturnToInbox(openItem);
          setOpenId(null);
        }}
        onRemove={() => {
          if (openItem) onRemove(openItem);
          setOpenId(null);
        }}
        {...(openPlace ? { onOpenPlace: () => onOpenPlace(openPlace.id) } : {})}
        readOnly={readOnly}
      />
    </div>
  );
}
