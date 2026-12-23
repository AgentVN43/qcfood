import { Fragment, useEffect, useMemo, useState } from 'react';
import { ArrowDown, Check, Footprints, Navigation, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { travelCategory } from '@/lib/travelCategories';
import { shortDate, todayIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { emptySlots, slotIndex, slotLabel, type DaySlot } from '@/lib/dayRhythms';
import { PlaceRow } from '@/components/PlaceRow';
import type { FoodNote, TimeSlot, TripPlaceItem } from '@/types';
import { dayRouteUrl, directionsUrl, openMapsUrl, routeLengthKm } from '../utils/directions';
import { distanceKm } from '../utils/geoCluster';
import { ItineraryItemDrawer } from './ItineraryItemDrawer';

export interface ItineraryBoardProps {
  items: TripPlaceItem[];
  /** Resolves the saved place behind an item, so the row can show its photo
   *  too. The item's own title is the fallback when nothing is saved. */
  place: (placeId: string) => FoodNote | undefined;
  /** ISO date of each day, index 0 = day 1. */
  dayDates: string[];
  /** The trip's own day slots, in order. */
  slots: readonly DaySlot[];
  onMove: (item: TripPlaceItem, dayNumber: number | null, slot: TimeSlot | null) => void;
  onUnschedule: (item: TripPlaceItem) => void;
  /** Back to the inbox with its votes, so a confirmed plan can be redone. */
  onReturnToInbox: (item: TripPlaceItem) => void;
  /** Saved places this person has already been to. */
  visitedPlaceIds: ReadonlySet<string>;
  onToggleVisited: (place: FoodNote) => void;
  onOpenPlace: (placeId: string) => void;
  /** Offline: the plan reads, but the day and slot cannot be changed. */
  readOnly?: boolean;
}

/**
 * The agreed places laid out day by day as a timeline. A row carries only what
 * is needed on the street — been there, how to get there — and tapping it opens
 * everything else. Moving is a choice, not a drag: dragging on a phone fights
 * the page scroll and gives keyboard and screen-reader users nothing.
 */
export function ItineraryBoard({
  items,
  place,
  dayDates,
  slots,
  onMove,
  onUnschedule,
  onReturnToInbox,
  visitedPlaceIds,
  onToggleVisited,
  onOpenPlace,
  readOnly = false,
}: ItineraryBoardProps) {
  const dayCount = Math.max(1, dayDates.length);
  const unscheduled = items.filter((i) => i.dayNumber == null);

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

  const row = (item: TripPlaceItem) => {
    const category = travelCategory(item.travelCategory);
    const saved = placeOf(item);
    const point = pointOf(item);
    const visited = saved ? visitedPlaceIds.has(saved.id) : false;
    const slot = slotLabel(item.timeSlot);

    return (
      <div className="flex items-center gap-1 rounded-2xl border border-border/70 bg-surface pr-2 shadow-card">
        <PlaceRow
          place={saved}
          title={nameOf(item)}
          subtitle={[slot || 'Chưa rõ buổi', item.note].filter(Boolean).join(' · ')}
          fallbackIcon={category.icon}
          fallbackClassName={cn(category.soft, category.text)}
          onClick={() => setOpenId(item.id)}
          className="min-w-0 flex-1 border-0 py-3"
        />
        {saved && (
          <button
            type="button"
            disabled={readOnly}
            aria-pressed={visited}
            aria-label={`Đã đến ${nameOf(item)}`}
            onClick={() => onToggleVisited(saved)}
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              visited ? 'bg-success-soft text-success' : 'text-muted-foreground'
            )}
          >
            {visited ? (
              <Check className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Footprints className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        )}
        {point && (
          <a
            href={directionsUrl(point)!}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Chỉ đường tới ${nameOf(item)}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Navigation className="h-5 w-5" aria-hidden="true" />
          </a>
        )}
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
      <div
        role="tablist"
        aria-label="Ngày trong chuyến"
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {unscheduled.length > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={activeDay === 0}
            onClick={() => setActiveDay(0)}
            className={cn(
              'shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors',
              activeDay === 0
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-muted-foreground'
            )}
          >
            Chưa xếp ({unscheduled.length})
          </button>
        )}
        {days.map(({ dayNumber, date, ordered }) => (
          <button
            key={dayNumber}
            type="button"
            role="tab"
            aria-selected={activeDay === dayNumber}
            onClick={() => setActiveDay(dayNumber)}
            className={cn(
              'shrink-0 rounded-xl border px-3.5 py-2 text-center text-xs font-semibold transition-colors',
              activeDay === dayNumber
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-muted-foreground'
            )}
          >
            Ngày {dayNumber}
            {ordered.length > 0 && (
              <span className="tabular ml-1">({ordered.length})</span>
            )}
            {date && <span className="tabular block font-normal">{shortDate(date)}</span>}
          </button>
        ))}
      </div>

      {activeDay === 0 ? (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold tracking-tight">
            Chưa xếp ngày ({unscheduled.length})
          </h4>
          <p className="text-xs text-muted-foreground">Chạm vào một điểm để chọn ngày và buổi.</p>
          <ul className="space-y-2">
            {unscheduled.map((item) => (
              <li key={item.id}>{row(item)}</li>
            ))}
          </ul>
        </section>
      ) : (
        shown && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold tracking-tight">
                Ngày {shown.dayNumber}
                {shown.date && (
                  <span className="tabular ml-1.5 font-normal text-muted-foreground">
                    {shortDate(shown.date)}
                  </span>
                )}
              </h4>
              {shown.km > 0 && (
                <span className="tabular text-xs text-muted-foreground">
                  ~{shown.km.toFixed(1)} km
                </span>
              )}
            </div>

            {shown.ordered.length === 0 ? (
              <p className="py-3 text-xs text-muted-foreground">
                Ngày này còn trống. Chạm vào một điểm đã chốt rồi chọn ngày này để xếp vào đây.
              </p>
            ) : (
              <>
                <ol>
                  {shown.ordered.map((item, index) => {
                    const from = index > 0 ? pointOf(shown.ordered[index - 1]!) : null;
                    const to = pointOf(item);
                    return (
                      <Fragment key={item.id}>
                        {index > 0 && (
                          <li className="tabular ml-6 flex min-h-6 items-center gap-1.5 border-l-2 border-dashed border-border-strong pl-3 text-xs text-muted-foreground">
                            {from && to && (
                              <>
                                <ArrowDown className="h-3 w-3" aria-hidden="true" />~
                                {distanceKm(from, to).toFixed(1)} km
                              </>
                            )}
                          </li>
                        )}
                        <li>{row(item)}</li>
                      </Fragment>
                    );
                  })}
                </ol>
                {shown.free.length > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Còn trống: {shown.free.map((slot) => slot.label).join(' · ')}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-2">
                  {shown.route.url && (
                    // A link, not a Button: our button has no asChild (no Radix
                    // Slot), and "open directions" must behave like a real link.
                    <a
                      href={shown.route.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                      Chỉ đường cả ngày
                    </a>
                  )}
                  {shown.route.droppedStops > 0 && (
                    <span className="text-xs text-warning">
                      Google chỉ nhận 9 điểm dừng — bỏ qua {shown.route.droppedStops} điểm cuối.
                    </span>
                  )}
                </div>
              </>
            )}
          </section>
        )
      )}

      {items.some((i) => i.dayNumber != null) && (
        <Button
          variant="ghost"
          size="sm"
          disabled={readOnly}
          onClick={() => {
            for (const item of items.filter((i) => i.dayNumber != null)) onUnschedule(item);
          }}
        >
          <Undo2 className="h-3.5 w-3.5" />
          Bỏ hết lịch xếp
        </Button>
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
        directionsHref={
          openItem && pointOf(openItem) ? directionsUrl(pointOf(openItem)!) : null
        }
        visited={openPlace ? visitedPlaceIds.has(openPlace.id) : false}
        onMove={(day, slot) => openItem && onMove(openItem, day, slot)}
        onReturnToInbox={() => {
          if (openItem) onReturnToInbox(openItem);
          setOpenId(null);
        }}
        {...(openPlace
          ? {
              onOpenPlace: () => onOpenPlace(openPlace.id),
              onToggleVisited: () => onToggleVisited(openPlace),
            }
          : {})}
        readOnly={readOnly}
      />
    </div>
  );
}
