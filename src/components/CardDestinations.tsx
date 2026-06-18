import { MapPin } from 'lucide-react';
import type { LocationAlbum } from '@/types';

interface CardDestinationsProps {
  destinations: LocationAlbum[];
  onSelect: (destination: LocationAlbum) => void;
}

/**
 * Horizontal, swipeable strip of destination image cards (CSS scroll-snap —
 * no carousel library needed). Each card shows the destination's featured image.
 */
export function CardDestinations({ destinations, onSelect }: CardDestinationsProps) {
  if (destinations.length === 0) return null;
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
      {destinations.map((destination) => (
        <button
          key={destination.id}
          type="button"
          onClick={() => onSelect(destination)}
          className="relative h-32 w-44 shrink-0 snap-start overflow-hidden rounded-xl border border-border bg-muted text-left"
          data-testid="destination-card"
        >
          {destination.imageUrl ? (
            <img
              src={destination.imageUrl}
              alt={destination.name}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <MapPin className="h-7 w-7" />
            </div>
          )}
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-6 text-sm font-semibold text-white">
            {destination.name}
          </span>
        </button>
      ))}
    </div>
  );
}
