import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Navigation, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { travelCategory } from '@/lib/travelCategories';
import { shortDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { emptySlots, slotIndex, type DaySlot } from '@/lib/dayRhythms';
import { PlaceRow } from '@/components/PlaceRow';
import type { FoodNote, TimeSlot, TripPlaceItem } from '@/types';
import { dayRouteUrl, directionsUrl, openMapsUrl, routeLengthKm } from '../utils/directions';
import { distanceKm } from '../utils/geoCluster';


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
  /** Offline: the plan reads, but the day and slot cannot be changed. */
  readOnly?: boolean;
}

/**
 * The agreed places laid out day by day, each day in four parts. Moving an item
 * is a select, not a drag: dragging on a phone fights the page scroll and gives
 * keyboard and screen-reader users nothing.
 */
export function ItineraryBoard({
  items,
  place,
  dayDates,
  slots,
  onMove,
  onUnschedule,
  onReturnToInbox,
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

  const row = (item: TripPlaceItem) => {
    const category = travelCategory(item.travelCategory);
    const saved = placeOf(item);
    const point = item.lat != null && item.lng != null ? { lat: item.lat, lng: item.lng } : null;
    // The link saved on the place first: coordinates only open a pin.
    const mapsHref = openMapsUrl(saved?.mapsUrl, item.sourceUrl, point);

    return (
      <li key={item.id} className="space-y-2 py-2.5">
        {/* The name gets a line to itself. Squeezed next to two selects and an
            icon it had about 80px on a phone, so every place read as an
            ellipsis — the one thing a stop on an itinerary must show. */}
        <PlaceRow
          place={saved}
          title={nameOf(item)}
          {...(item.note ? { subtitle: item.note } : {})}
          fallbackIcon={category.icon}
          fallbackClassName={cn(category.soft, category.text)}
          size="sm"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor={`slot-${item.id}`}>
            Buổi cho {nameOf(item)}
          </label>
          <select
            id={`slot-${item.id}`}
            disabled={readOnly}
            value={item.timeSlot ?? ''}
            onChange={(e) =>
              onMove(item, item.dayNumber, (e.target.value || null) as TimeSlot | null)
            }
            className="h-9 rounded-lg border border-border bg-surface px-2 text-xs"
          >
            <option value="">Chưa rõ buổi</option>
            {slots.map((slot) => (
              <option key={slot.id} value={slot.id}>
                {slot.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor={`day-${item.id}`}>
            Ngày cho {nameOf(item)}
          </label>
          <select
            id={`day-${item.id}`}
            disabled={readOnly}
            value={item.dayNumber ?? ''}
            onChange={(e) => {
              const value = e.target.value;
              onMove(item, value ? Number(value) : null, item.timeSlot);
            }}
            className="h-9 rounded-lg border border-border bg-surface px-2 text-xs"
          >
            <option value="">Chưa xếp</option>
            {Array.from({ length: dayCount }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                Ngày {i + 1}
              </option>
            ))}
          </select>

          <div className="ml-auto flex items-center gap-0.5">
            {mapsHref && (
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Mở ${nameOf(item)} trên Google Maps`}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
            {point && (
              <a
                href={directionsUrl(point)!}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Chỉ đường tới ${nameOf(item)}`}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              disabled={readOnly}
              onClick={() => onReturnToInbox(item)}
              aria-label={`Trả ${nameOf(item)} về hộp gom`}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </li>
    );
  };

  /**
   * Which day is on screen. Tabs, not a long page: three days stacked meant
   * scrolling past day 1 to reach day 3, and no way to see a day whole.
   * 0 = the "chưa xếp" pile, which only exists while something is unplaced.
   */
  const [activeDay, setActiveDay] = useState(unscheduled.length > 0 ? 0 : 1);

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
        className="flex gap-1 overflow-x-auto rounded-xl border border-border p-1"
      >
        {unscheduled.length > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={activeDay === 0}
            onClick={() => setActiveDay(0)}
            className={cn(
              'shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
              activeDay === 0 ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
            )}
          >
            Chưa xếp ({unscheduled.length})
          </button>
        )}
        {days.map(({ dayNumber, ordered }) => (
          <button
            key={dayNumber}
            type="button"
            role="tab"
            aria-selected={activeDay === dayNumber}
            onClick={() => setActiveDay(dayNumber)}
            className={cn(
              'shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
              activeDay === dayNumber
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground'
            )}
          >
            Ngày {dayNumber}
            {ordered.length > 0 && (
              <span className="tabular ml-1 opacity-70">({ordered.length})</span>
            )}
          </button>
        ))}
      </div>

      {activeDay === 0 ? (
        <section className="rounded-2xl border border-dashed border-border-strong bg-surface-subtle p-3.5">
          <h4 className="text-sm font-semibold tracking-tight">
            Chưa xếp ngày ({unscheduled.length})
          </h4>
          <ul className="divide-y divide-border/60">{unscheduled.map(row)}</ul>
        </section>
      ) : (
        shown && (
          <section className="rounded-2xl border border-border/70 bg-surface p-3.5 shadow-card">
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
                Chưa có điểm nào cho ngày này — đổi “Ngày” ở một mục để xếp vào đây.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-border/60">{shown.ordered.map(row)}</ul>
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
    </div>
  );
}
