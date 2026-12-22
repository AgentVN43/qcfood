import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight, MapPin } from 'lucide-react';
import { travelCategory } from '@/lib/travelCategories';
import { slotLabel, slotsOf } from '@/lib/dayRhythms';
import { shortDate, todayIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PlaceThumb } from '@/components/PlaceThumb';
import type { FoodNote, Trip, TripPlaceItem } from '@/types';
import { dayNumberOn, daysUntil, stopsOnDay, type TripPhase } from '../utils/tripPicker';

export interface CurrentTripCardProps {
  trip: Trip;
  phase: TripPhase;
  items: TripPlaceItem[];
  /** Resolves the saved place behind an item, for its name and its photo. */
  place: (placeId: string) => FoodNote | undefined;
  destinationName?: string;
}

/**
 * The trip being travelled, at the top of the home screen with today's stops on
 * it. Mid-trip this is the screen someone opens over and over, and before this
 * card it took three taps to reach the plan for the day.
 */
export function CurrentTripCard({
  trip,
  phase,
  items,
  place,
  destinationName,
}: CurrentTripCardProps) {
  const today = todayIso();
  const day = dayNumberOn(trip, today);
  const stops = stopsOnDay(items, day, slotsOf(trip.slots));
  const until = daysUntil(trip, today);

  const placeOf = (item: TripPlaceItem) => (item.placeId ? place(item.placeId) : undefined);

  const nameOf = (item: TripPlaceItem): string =>
    placeOf(item)?.placeName || item.title || travelCategory(item.travelCategory).label;

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{phase === 'ongoing' ? 'Chuyến đang đi' : 'Chuyến sắp tới'}</h2>

      <Link
        to={`/trips/${trip.id}`}
        className="block rounded-2xl border border-border/70 bg-surface p-4 shadow-card transition-transform active:scale-[0.99] motion-reduce:active:scale-100"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold tracking-tight">{trip.name}</p>
            <p className="tabular mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {shortDate(trip.startDate)} – {shortDate(trip.endDate)}
              {destinationName && (
                <>
                  <span aria-hidden="true">·</span>
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{destinationName}</span>
                </>
              )}
            </p>
          </div>
          <span
            className={cn(
              'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
              phase === 'ongoing' ? 'bg-primary-soft text-primary' : 'bg-surface-subtle text-muted-foreground'
            )}
          >
            {phase === 'ongoing'
              ? day !== null
                ? `Ngày ${day}`
                : 'Đang đi'
              : until === 0
                ? 'Hôm nay'
                : `Còn ${until} ngày`}
          </span>
          <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </div>

        {phase === 'ongoing' && (
          <div className="mt-3 border-t border-border/70 pt-3">
            {stops.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Hôm nay chưa xếp điểm nào — mở chuyến để chốt lịch.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {stops.slice(0, 3).map((item) => {
                  const category = travelCategory(item.travelCategory);
                  const slot = slotLabel(item.timeSlot);
                  return (
                    <li key={item.id} className="flex items-center gap-2 text-sm">
                      <PlaceThumb
                        place={placeOf(item)}
                        fallbackIcon={category.icon}
                        fallbackClassName={cn(category.soft, category.text)}
                        size="sm"
                        className="h-8 w-8"
                      />
                      {slot && (
                        <span className="w-10 shrink-0 text-xs text-muted-foreground">{slot}</span>
                      )}
                      <span className="truncate">{nameOf(item)}</span>
                    </li>
                  );
                })}
                {stops.length > 3 && (
                  <li className="text-xs text-muted-foreground">
                    và {stops.length - 3} điểm nữa hôm nay
                  </li>
                )}
              </ul>
            )}
          </div>
        )}
      </Link>
    </section>
  );
}
