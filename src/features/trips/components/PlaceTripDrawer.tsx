import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/components/Toast';
import { slotsOf, suggestSlot } from '@/lib/dayRhythms';
import * as trips from '@/services/tripsService';
import type { FoodNote, Trip } from '@/types';
import * as tripPlaces from '../services/tripPlacesService';
import { groupForSavedPlace } from '../utils/placeFromTrip';
import { AddToTripDrawer } from './AddToTripDrawer';

export interface PlaceTripDrawerProps {
  /** The place to send to a trip; null closes the drawer. */
  place: FoodNote | null;
  onClose: () => void;
}

/**
 * "Thêm vào chuyến" for a saved place, wherever the button is. One component so
 * every door puts the place in the shared inbox by the same rules.
 *
 * Trips are fetched when it opens, not with the screen: most visits never add
 * anything to a trip.
 */
export function PlaceTripDrawer({ place, onClose }: PlaceTripDrawerProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  const [tripIdsWithPlace, setTripIdsWithPlace] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const placeId = place?.id;

  useEffect(() => {
    if (!placeId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([trips.getMyTrips(), tripPlaces.getTripIdsWithPlace(placeId)])
      .then(([mine, used]) => {
        if (cancelled) return;
        setMyTrips(mine);
        setTripIdsWithPlace(used);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        toast(error instanceof Error ? error.message : 'Không tải được danh sách chuyến.', 'error');
        // Left open it would claim there are no trips.
        onClose();
      });
    return () => {
      cancelled = true;
    };
    // Only a different place is a reason to fetch again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId]);

  const add = async (tripId: string) => {
    if (!place) return;
    // The trip's own rhythm decides which slot a meal time maps to, so read it
    // from the trip we are adding to rather than assuming the standard four.
    const target = myTrips.find((t) => t.id === tripId);
    const slot = suggestSlot(place.mealTimes, slotsOf(target?.slots));
    await tripPlaces.addTripPlace({
      tripId,
      placeId: place.id,
      status: 'inbox',
      travelCategory: groupForSavedPlace(place),
      title: place.placeName,
      ...(slot ? { timeSlot: slot } : {}),
      ...(place.lat != null && place.lng != null ? { lat: place.lat, lng: place.lng } : {}),
    });
    toast('Đã thêm vào hộp gom của chuyến.', 'success');
  };

  return (
    <AddToTripDrawer
      open={place !== null}
      onOpenChange={(open) => !open && onClose()}
      placeName={place?.placeName ?? ''}
      isPrivate={place?.isPublic === false}
      trips={myTrips}
      tripIdsWithPlace={tripIdsWithPlace}
      loading={loading}
      onAdd={add}
      onCreateTrip={() => navigate('/trips/new')}
    />
  );
}
