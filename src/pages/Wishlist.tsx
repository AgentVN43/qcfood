import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Bookmark, CalendarDays, Check, MapPin, Plus } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteCard } from '@/components/NoteCard';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { formatDateRange } from '@/lib/format';
import { cn } from '@/lib/utils';
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import * as wishlist from '@/services/wishlistService';
import * as trips from '@/services/tripsService';
import type { Category, FoodNote, LocationAlbum, RatingSummary, Trip } from '@/types';

/** Trips you could still add a place to: anything not already finished. */
const isOpenTrip = (trip: Trip, today: string) => trip.endDate >= today;

/**
 * "Muốn đi" — the places this person is collecting, with no trip involved.
 *
 * It lives on the notebook side of the app, not under "Chuyến đi", because
 * collecting happens long before a trip exists and goes on after one ends. A
 * trip starts and finishes; this list does neither. Putting it under the trip
 * tab was what made the two halves of the app feel like one argument with
 * itself — and why tapping "Chuyến đi" used to show something that was not a trip.
 *
 * It still reaches across to the trip layer in one direction only: you can send
 * a place to a trip from here. Nothing here depends on a trip existing.
 */
export function WishlistPage() {
  const navigate = useNavigate();
  const { configured } = useAuth();

  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [allPlaces, setAllPlaces] = useState<FoodNote[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});
  const [loading, setLoading] = useState(true);
  const [addingPlace, setAddingPlace] = useState<FoodNote | null>(null);

  const today = format(new Date(), 'yyyy-MM-dd');

  const reload = useCallback(async () => {
    const [ids, visible, dests, cats, tripList] = await Promise.all([
      wishlist.getMyWishlistIds(),
      places.getVisiblePlaces(),
      places.getLocationAlbums(),
      places.getCategories(),
      trips.getMyTrips(),
    ]);
    setWishlistIds(ids);
    setAllPlaces(visible);
    setDestinations(dests);
    setCategories(cats);
    setMyTrips(tripList);
    setLoading(false);
    const wanted = visible.filter((p) => ids.has(p.id));
    setSummaries(await reviews.getRatingSummaries(wanted.map((p) => p.id)));
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const categoryName = useCallback(
    (id: string) => categories.find((c) => c.id === id)?.name ?? 'Không rõ',
    [categories]
  );

  const groups = useMemo(() => {
    const wanted = allPlaces.filter((p) => wishlistIds.has(p.id));
    const named = destinations
      .map((dest) => ({
        destination: dest.name,
        items: wanted
          .filter((p) => p.locationAlbumId === dest.id)
          .sort((a, b) => b.createdAt - a.createdAt),
      }))
      .filter((g) => g.items.length > 0);
    // A place with no destination is still wanted; it just has nowhere to sit.
    // Dropping it would make the list quietly lose entries.
    const loose = wanted.filter((p) => !p.locationAlbumId);
    return loose.length > 0
      ? [...named, { destination: 'Chưa gán điểm đến', items: loose }]
      : named;
  }, [allPlaces, wishlistIds, destinations]);

  const openTrips = useMemo(
    () => myTrips.filter((t) => isOpenTrip(t, today)).sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [myTrips, today]
  );

  const toggleTripPlace = async (trip: Trip, placeId: string) => {
    try {
      if (trip.placeIds.includes(placeId)) await trips.removePlaceFromTrip(trip.id, placeId);
      else await trips.addPlaceToTrip(trip.id, placeId);
      setMyTrips(await trips.getMyTrips());
    } catch {
      // Best-effort; the dialog stays open so the user can try again.
    }
  };

  return (
    <div className="space-y-4">
      <ScreenHeader title="Muốn đi" />

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : !configured ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <Bookmark className="h-10 w-10" />
          <p>Đăng nhập để lưu những quán bạn muốn đi.</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <Bookmark className="h-10 w-10" />
          <p>Chưa có quán nào trong “Muốn đi”.</p>
          <p className="text-xs">Mở một quán và bấm “Muốn đi” để lưu lại cho sau này.</p>
        </div>
      ) : (
        groups.map(({ destination, items }) => (
          <section key={destination} className="space-y-2">
            <h2 className="flex items-center gap-1.5 font-semibold">
              <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
              {destination}
              <span className="text-sm font-normal text-muted-foreground">({items.length})</span>
            </h2>
            <div className="space-y-3">
              {items.map((note) => (
                <div key={note.id} className="space-y-1">
                  <NoteCard
                    note={note}
                    categoryName={categoryName(note.categoryId)}
                    locationName={destination}
                    {...(summaries[note.id] ? { ratingSummary: summaries[note.id]! } : {})}
                    onOpen={(p) => navigate(`/place/${p.id}`)}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setAddingPlace(note)}
                  >
                    <Plus className="h-4 w-4" /> Thêm vào chuyến
                  </Button>
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      <Dialog
        open={Boolean(addingPlace)}
        onClose={() => setAddingPlace(null)}
        title="Thêm vào chuyến"
      >
        {addingPlace &&
          (openTrips.length === 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Chưa có chuyến nào đang mở. Tạo một chuyến trước rồi thêm quán vào.
              </p>
              <Button
                className="w-full"
                onClick={() => {
                  setAddingPlace(null);
                  navigate('/trips/new');
                }}
              >
                <Plus className="h-4 w-4" /> Tạo chuyến mới
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {openTrips.map((trip) => {
                const inTrip = trip.placeIds.includes(addingPlace.id);
                return (
                  <button
                    key={trip.id}
                    type="button"
                    onClick={() => void toggleTripPlace(trip, addingPlace.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg border p-3 text-left transition-colors',
                      inTrip ? 'border-primary bg-primary/5' : 'border-border'
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                        inTrip
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border'
                      )}
                    >
                      {inTrip && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {trip.name || 'Chuyến không tên'}
                      </span>
                      <span className="tabular block text-xs text-muted-foreground">
                        {formatDateRange(trip.startDate, trip.endDate)}
                      </span>
                    </span>
                  </button>
                );
              })}
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setAddingPlace(null);
                  navigate('/trips/new');
                }}
              >
                <CalendarDays className="h-4 w-4" /> Tạo chuyến mới
              </Button>
            </div>
          ))}
      </Dialog>
    </div>
  );
}
