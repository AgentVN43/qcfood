import { useMemo } from 'react';
import { Navigation, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { travelCategory } from '@/lib/travelCategories';
import { shortDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { emptySlots, slotIndex, type DaySlot } from '@/lib/dayRhythms';
import type { TimeSlot, TripPlaceItem } from '@/types';
import { dayRouteUrl, directionsUrl, routeLengthKm } from '../utils/directions';
import { distanceKm } from '../utils/geoCluster';


export interface ItineraryBoardProps {
  items: TripPlaceItem[];
  /** Resolves a saved place's name; the item's own title is the fallback. */
  placeName: (placeId: string) => string | undefined;
  /** ISO date of each day, index 0 = day 1. */
  dayDates: string[];
  /** The trip's own day slots, in order. */
  slots: readonly DaySlot[];
  onMove: (item: TripPlaceItem, dayNumber: number | null, slot: TimeSlot | null) => void;
  onUnschedule: (item: TripPlaceItem) => void;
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
  placeName,
  dayDates,
  slots,
  onMove,
  onUnschedule,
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

  const nameOf = (item: TripPlaceItem) =>
    (item.placeId ? placeName(item.placeId) : undefined) ||
    item.title ||
    travelCategory(item.travelCategory).label;

  const row = (item: TripPlaceItem) => {
    const category = travelCategory(item.travelCategory);
    return (
      <li key={item.id} className="flex items-center gap-2.5 py-1.5">
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
            category.soft,
            category.text
          )}
        >
          <category.icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{nameOf(item)}</span>
          {item.note && (
            <span className="block truncate text-xs text-muted-foreground">{item.note}</span>
          )}
        </span>

        {item.lat != null && item.lng != null && (
          <a
            href={directionsUrl({ lat: item.lat, lng: item.lng })!}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Chỉ đường tới ${nameOf(item)}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Navigation className="h-4 w-4" aria-hidden="true" />
          </a>
        )}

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
          className="h-9 shrink-0 rounded-lg border border-border bg-surface px-2 text-xs"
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
          className="h-9 shrink-0 rounded-lg border border-border bg-surface px-2 text-xs"
        >
          <option value="">Chưa xếp</option>
          {Array.from({ length: dayCount }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Ngày {i + 1}
            </option>
          ))}
        </select>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      {unscheduled.length > 0 && (
        <section className="rounded-2xl border border-dashed border-border-strong bg-surface-subtle p-3.5">
          <h4 className="text-sm font-semibold tracking-tight">
            Chưa xếp ngày ({unscheduled.length})
          </h4>
          <ul className="divide-y divide-border/60">{unscheduled.map(row)}</ul>
        </section>
      )}

      {days.map(({ dayNumber, date, ordered, route, free, km }) => (
        <section key={dayNumber} className="rounded-2xl border border-border/70 bg-surface p-3.5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold tracking-tight">
              Ngày {dayNumber}
              {date && <span className="tabular ml-1.5 font-normal text-muted-foreground">{shortDate(date)}</span>}
            </h4>
            {km > 0 && (
              <span className="tabular text-xs text-muted-foreground">~{km.toFixed(1)} km</span>
            )}
          </div>

          {ordered.length === 0 ? (
            <p className="py-3 text-xs text-muted-foreground">
              Chưa có điểm nào — chọn “Ngày {dayNumber}” ở một mục phía trên.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border/60">{ordered.map(row)}</ul>
              {free.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Còn trống: {free.map((slot) => slot.label).join(' · ')}
                </p>
              )}
              <div className="mt-2 flex items-center gap-2">
                {route.url && (
                  // A link, not a Button: our button has no asChild (no Radix Slot),
                  // and "open directions" must behave like a real link.
                  <a
                    href={route.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    Chỉ đường cả ngày
                  </a>
                )}
                {route.droppedStops > 0 && (
                  <span className="text-xs text-warning">
                    Google chỉ nhận 9 điểm dừng — bỏ qua {route.droppedStops} điểm cuối.
                  </span>
                )}
              </div>
            </>
          )}
        </section>
      ))}

      {items.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          disabled={readOnly}
          onClick={() => {
            const scheduled = items.filter((i) => i.dayNumber != null);
            for (const item of scheduled) onUnschedule(item);
          }}
        >
          <Undo2 className="h-3.5 w-3.5" />
          Bỏ hết lịch xếp
        </Button>
      )}
    </div>
  );
}
