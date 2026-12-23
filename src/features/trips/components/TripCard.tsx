import { Link } from 'react-router-dom';
import { CalendarDays, MapPin } from 'lucide-react';
import { formatTripLength } from '@/components/DateRangePicker';
import { Badge } from '@/components/ui/badge';
import { formatDateRange } from '@/lib/format';
import type { LocationAlbum, Trip } from '@/types';
import type { TripPhase } from '../utils/tripPicker';

export interface TripCardProps {
  trip: Trip;
  phase: TripPhase;
  destination?: LocationAlbum | undefined;
}

const PHASE_BADGE = {
  ongoing: { label: 'Đang đi', variant: 'warning' },
  upcoming: { label: 'Sắp tới', variant: 'default' },
  past: { label: 'Đã đi', variant: 'secondary' },
} as const;

/** One trip in the list. Always a way into the trip, finished or not: the
 *  money and the photos are mostly dealt with after coming home. */
export function TripCard({ trip, phase, destination }: TripCardProps) {
  const badge = PHASE_BADGE[phase];
  return (
    <Link
      to={`/trips/${trip.id}`}
      className="block overflow-hidden rounded-2xl border border-border/70 bg-surface shadow-card transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:active:scale-100"
    >
      <div className="relative h-28 bg-primary">
        {destination?.imageUrl && (
          <img
            src={destination.imageUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        )}
        <Badge variant={badge.variant} className="absolute left-2.5 top-2.5">
          {badge.label}
        </Badge>
      </div>
      <div className="space-y-1 p-3.5">
        <h2 className="truncate text-base font-semibold tracking-tight">
          {trip.name || 'Chuyến không tên'}
        </h2>
        <p className="tabular flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {formatDateRange(trip.startDate, trip.endDate)} ·{' '}
          {formatTripLength(trip.startDate, trip.endDate)}
        </p>
        <p className="tabular flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {destination ? `${destination.name} · ` : ''}
          {trip.placeIds.length} địa điểm
        </p>
      </div>
    </Link>
  );
}
