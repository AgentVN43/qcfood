import { MapPin } from 'lucide-react';
import type { LocationAlbum } from '@/types';

interface CardDestinationsProps {
  destinations: LocationAlbum[];
  /** How many places each one has, by id. */
  counts: ReadonlyMap<string, number>;
  onSelect: (destination: LocationAlbum) => void;
}

/**
 * Horizontal, swipeable strip of destination image cards (CSS scroll-snap —
 * no carousel library needed). Each card shows the destination's featured image.
 */
export function CardDestinations({ destinations, counts, onSelect }: CardDestinationsProps) {
  if (destinations.length === 0) return null;
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
      {destinations.map((destination) => (
        <button
          key={destination.id}
          type="button"
          onClick={() => onSelect(destination)}
          className="relative h-36 w-44 shrink-0 snap-start overflow-hidden rounded-2xl border border-border/70 bg-muted text-left shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          data-testid="destination-card"
        >
          {destination.imageUrl ? (
            <img
              src={destination.imageUrl}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <MapPin className="h-7 w-7" />
            </div>
          )}
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2.5 pt-8 text-white">
            <span className="block truncate text-sm font-bold">{destination.name}</span>
            <span className="tabular block text-xs text-white/85">
              {counts.get(destination.id) ?? 0} địa điểm
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
