import { useEffect, useState } from 'react';
import { todayIso } from '@/lib/format';
import * as trips from '@/services/tripsService';
import { loadOrCopy } from '@/services/offlineCopy';
import { readCachedTrip } from '../services/tripOffline';
import * as tripPlaces from '../services/tripPlacesService';
import { currentTrip, type RankedTrip } from '../utils/tripPicker';
import { CurrentTripCard } from './CurrentTripCard';
import type { FoodNote, LocationAlbum, TripPlaceItem } from '@/types';

export interface CurrentTripSectionProps {
  /** Used to name a stop that points at a saved place. */
  places: FoodNote[];
  destinations: LocationAlbum[];
}

/**
 * Loads the trip for the home screen and renders it, or nothing at all. It is
 * a section of its own, and lazily loaded, so the trip code stays out of the
 * first screen's bundle: it cannot paint before its own query returns anyway.
 */
export function CurrentTripSection({ places, destinations }: CurrentTripSectionProps) {
  const [trip, setTrip] = useState<RankedTrip | null>(null);
  const [items, setItems] = useState<TripPlaceItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const found = currentTrip(await trips.getMyTrips(), todayIso());
        const stops = found
          ? await loadOrCopy(
              () => tripPlaces.getTripPlaces(found.trip.id),
              async () => (await readCachedTrip(found.trip.id))?.items
            )
          : [];
        if (cancelled) return;
        setTrip(found);
        setItems(stops);
      } catch {
        // Signed out, or offline with no copy: the rest of the home screen still works.
        if (!cancelled) {
          setTrip(null);
          setItems([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!trip) return null;

  // locationName elsewhere falls back to 'Không rõ'; a name we do not have is
  // better left off the card than shown as a placeholder.
  const destination = destinations.find((d) => d.id === trip.trip.destinationId);

  return (
    <CurrentTripCard
      trip={trip.trip}
      phase={trip.phase}
      items={items}
      place={(placeId) => places.find((p) => p.id === placeId)}
      {...(destination ? { destinationName: destination.name } : {})}
    />
  );
}
