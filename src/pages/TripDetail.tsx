import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { CalendarDays, MapPin, Pencil, X } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteCard } from '@/components/NoteCard';
import { Button } from '@/components/ui/button';
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import * as trips from '@/services/tripsService';
import type { Category, FoodNote, LocationAlbum, RatingSummary, Trip } from '@/types';

const dayMs = (date: string) => new Date(`${date}T00:00:00`).getTime();
function formatDateRange(start: string, end: string): string {
  const s = format(dayMs(start), 'dd/MM/yyyy');
  const e = format(dayMs(end), 'dd/MM/yyyy');
  return s === e ? s : `${format(dayMs(start), 'dd/MM')} – ${e}`;
}

/** Read-only trip overview: basic info + the places added to the plan. */
export function TripDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [trip, setTrip] = useState<Trip | null | undefined>(undefined);
  const [allPlaces, setAllPlaces] = useState<FoodNote[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});

  const reload = useCallback(async () => {
    const [myTrips, visible, dests, cats] = await Promise.all([
      trips.getMyTrips(),
      places.getVisiblePlaces(),
      places.getLocationAlbums(),
      places.getCategories(),
    ]);
    const found = myTrips.find((t) => t.id === id) ?? null;
    setTrip(found);
    setAllPlaces(visible);
    setDestinations(dests);
    setCategories(cats);
    if (found) setSummaries(await reviews.getRatingSummaries(found.placeIds));
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const categoryName = useCallback(
    (cid: string) => categories.find((c) => c.id === cid)?.name ?? 'Không rõ',
    [categories]
  );

  // Trip places resolved + grouped by destination.
  const groups = useMemo(() => {
    if (!trip) return [];
    const ids = new Set(trip.placeIds);
    const items = allPlaces.filter((p) => ids.has(p.id));
    return destinations
      .map((d) => ({ destination: d, items: items.filter((p) => p.locationAlbumId === d.id) }))
      .filter((g) => g.items.length > 0);
  }, [trip, allPlaces, destinations]);

  const handleRemove = async (placeId: string) => {
    if (!trip) return;
    await trips.removePlaceFromTrip(trip.id, placeId);
    setTrip({ ...trip, placeIds: trip.placeIds.filter((p) => p !== placeId) });
  };

  if (trip === undefined) return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  if (trip === null) {
    return (
      <div>
        <ScreenHeader title="Không tìm thấy" fallback="/trips" />
        <p className="text-sm text-muted-foreground">Chuyến này không tồn tại hoặc đã bị xoá.</p>
      </div>
    );
  }

  const destinationName = destinations.find((d) => d.id === trip.destinationId)?.name;

  return (
    <div className="space-y-4">
      <ScreenHeader title={trip.name || 'Chuyến không tên'} fallback="/trips">
        <Button size="sm" variant="outline" onClick={() => navigate(`/trips/${trip.id}/edit`)}>
          <Pencil className="h-4 w-4" /> Sửa
        </Button>
      </ScreenHeader>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <CalendarDays className="h-4 w-4 text-primary" />
          {formatDateRange(trip.startDate, trip.endDate)}
        </span>
        {destinationName && (
          <span className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-primary" />
            {destinationName}
          </span>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="font-semibold">Quán trong kế hoạch ({trip.placeIds.length})</h2>
        {groups.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Chưa có quán nào. Thêm quán từ tab “Muốn đi”.
          </p>
        ) : (
          groups.map(({ destination, items }) => (
            <section key={destination.id} className="space-y-2">
              <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                <MapPin className="h-3 w-3" />
                {destination.name}
              </p>
              {items.map((note) => (
                <div key={note.id} className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <NoteCard
                      note={note}
                      categoryName={categoryName(note.categoryId)}
                      locationName={destination.name}
                      ratingSummary={summaries[note.id]}
                      onOpen={(n) => navigate(`/place/${n.id}`)}
                    />
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Bỏ khỏi kế hoạch"
                    onClick={() => void handleRemove(note.id)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </section>
          ))
        )}
      </div>
    </div>
  );
}
