import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Bookmark, CalendarDays, Check, Footprints, MapPin, Plus } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteCard } from '@/components/NoteCard';
import { ImageTile } from '@/components/ImageTile';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import * as wishlist from '@/services/wishlistService';
import * as checkins from '@/services/checkinsService';
import * as trips from '@/services/tripsService';
import type { Category, FoodNote, LocationAlbum, RatingSummary, Trip } from '@/types';

type View = 'wishlist' | 'plan' | 'route';

interface RouteStop {
  place: FoodNote;
  createdAt: number;
}

/** A gap longer than this between check-ins starts a new (unnamed) trip cluster. */
const TRIP_GAP_MS = 7 * 24 * 60 * 60 * 1000;

const dayStartMs = (date: string) => new Date(`${date}T00:00:00`).getTime();
const dayEndMs = (date: string) => new Date(`${date}T23:59:59.999`).getTime();

type TripStatus = 'upcoming' | 'ongoing' | 'past';

/** Date-based status: upcoming → ongoing → past (no manual transition). */
function tripStatus(trip: Trip, today: string): TripStatus {
  if (trip.endDate < today) return 'past';
  if (trip.startDate > today) return 'upcoming';
  return 'ongoing';
}

/** "12/06/2026" or "12 – 14/06/2026". */
function formatDateRange(start: string, end: string): string {
  const s = format(dayStartMs(start), 'dd/MM/yyyy');
  const e = format(dayStartMs(end), 'dd/MM/yyyy');
  return s === e ? s : `${format(dayStartMs(start), 'dd/MM')} – ${e}`;
}

function tripDateLabel(stops: RouteStop[]): string {
  const first = stops[0]?.createdAt;
  const last = stops[stops.length - 1]?.createdAt;
  if (first == null || last == null) return '';
  const s = format(first, 'dd/MM/yyyy');
  const e = format(last, 'dd/MM/yyyy');
  return s === e ? s : `${format(first, 'dd/MM')} – ${e}`;
}

/** Splits chronological stops into clusters by time gap (fallback for orphans). */
function clusterIntoTrips(stops: RouteStop[]): RouteStop[][] {
  const clusters: RouteStop[][] = [];
  for (const stop of stops) {
    const current = clusters[clusters.length - 1];
    const prev = current?.[current.length - 1];
    if (current && prev && stop.createdAt - prev.createdAt <= TRIP_GAP_MS) current.push(stop);
    else clusters.push([stop]);
  }
  return clusters;
}

function groupByDestination(
  stops: RouteStop[],
  destinations: LocationAlbum[]
): { destination: LocationAlbum; items: RouteStop[] }[] {
  return destinations
    .map((d) => ({ destination: d, items: stops.filter((s) => s.place.locationAlbumId === d.id) }))
    .filter((g) => g.items.length > 0);
}

/** One chronological timeline (dots + connecting path). */
function TripTimeline({ stops, onOpen }: { stops: RouteStop[]; onOpen: (p: FoodNote) => void }) {
  return (
    <ol>
      {stops.map((stop, i) => (
        <li key={`${stop.place.id}-${stop.createdAt}`} className="flex gap-3">
          <div className="flex flex-col items-center pt-3">
            <span className="h-3 w-3 shrink-0 rounded-full bg-primary ring-2 ring-background" />
            {i < stops.length - 1 && <span className="w-px flex-1 bg-border" />}
          </div>
          <button
            type="button"
            onClick={() => onOpen(stop.place)}
            className="mb-2 flex flex-1 gap-3 rounded-2xl border border-border/70 bg-surface p-2.5 text-left shadow-card transition-transform active:scale-[0.99] motion-reduce:active:scale-100"
          >
            {stop.place.images[0] ? (
              <ImageTile image={stop.place.images[0]} alt={stop.place.placeName} className="h-14 w-14 shrink-0" />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Footprints className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0 flex-1 self-center">
              <h3 className="truncate text-sm font-medium">{stop.place.placeName}</h3>
              <p className="text-xs text-muted-foreground">{format(stop.createdAt, 'HH:mm · dd/MM/yyyy')}</p>
            </div>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** An ongoing/finished trip: actual route grouped by destination + planned vs actual. */
function TripRouteSection({
  trip,
  stops,
  ongoing,
  destinations,
  onOpen,
}: {
  trip: Trip;
  stops: RouteStop[];
  ongoing: boolean;
  destinations: LocationAlbum[];
  onOpen: (p: FoodNote) => void;
}) {
  const visited = new Set(stops.map((s) => s.place.id)).size;
  const byDest = groupByDestination(stops, destinations);
  return (
    <section className="space-y-2 rounded-xl border border-border p-3">
      <div>
        <h2 className="flex items-center gap-2 font-semibold">
          {trip.name || 'Chuyến không tên'}
          {ongoing && <Badge variant="warning">Đang đi</Badge>}
        </h2>
        <p className="text-xs text-muted-foreground">
          {formatDateRange(trip.startDate, trip.endDate)} · dự định {trip.placeIds.length} · đã đến {visited}
        </p>
      </div>
      {byDest.length === 0 ? (
        <p className="text-xs text-muted-foreground">Chưa check-in quán nào trong chuyến này.</p>
      ) : (
        byDest.map(({ destination, items }) => (
          <div key={destination.id} className="space-y-1">
            <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <MapPin className="h-3 w-3" />
              {destination.name}
            </p>
            <TripTimeline stops={items} onOpen={onOpen} />
          </div>
        ))
      )}
    </section>
  );
}

/** Loose check-ins not covered by any trip — gap-clustered, grouped by destination. */
function OrphanGroup({
  destination,
  stops,
  onOpen,
}: {
  destination: LocationAlbum;
  stops: RouteStop[];
  onOpen: (p: FoodNote) => void;
}) {
  const clusters = clusterIntoTrips(stops);
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-1.5 font-semibold">
        <MapPin className="h-4 w-4 text-primary" />
        {destination.name}
      </h2>
      {[...clusters].reverse().map((cluster, i) => (
        <div key={cluster[0]?.createdAt ?? i} className="space-y-1">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {tripDateLabel(cluster)}
          </h3>
          <TripTimeline stops={cluster} onOpen={onOpen} />
        </div>
      ))}
    </section>
  );
}

/**
 * "Chuyến" — three stages of a trip (cloud-only):
 *  • Muốn đi: wishlist pool grouped by destination.
 *  • Kế hoạch: upcoming/ongoing trips you create (date range + curated places).
 *  • Hành trình: finished trips (route from check-ins) + loose check-ins.
 */
export function TripListPage() {
  const navigate = useNavigate();
  const { configured } = useAuth();

  const [view, setView] = useState<View>('wishlist');
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [myCheckins, setMyCheckins] = useState<checkins.MyCheckin[]>([]);
  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  const [allPlaces, setAllPlaces] = useState<FoodNote[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});
  const [loading, setLoading] = useState(true);
  const [addingPlace, setAddingPlace] = useState<FoodNote | null>(null);

  const today = format(new Date(), 'yyyy-MM-dd');

  const reload = useCallback(async () => {
    const [ids, checkinList, tripList, visible, dests, cats] = await Promise.all([
      wishlist.getMyWishlistIds(),
      checkins.getMyCheckins(),
      trips.getMyTrips(),
      places.getVisiblePlaces(),
      places.getLocationAlbums(),
      places.getCategories(),
    ]);
    setWishlistIds(ids);
    setMyCheckins(checkinList);
    setMyTrips(tripList);
    setAllPlaces(visible);
    setDestinations(dests);
    setCategories(cats);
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

  const placeById = useMemo(() => new Map(allPlaces.map((p) => [p.id, p])), [allPlaces]);

  // Muốn đi: wishlist grouped by destination.
  const wishlistGroups = useMemo(() => {
    const wanted = allPlaces.filter((p) => wishlistIds.has(p.id));
    return destinations
      .map((dest) => ({
        destination: dest,
        items: wanted.filter((p) => p.locationAlbumId === dest.id).sort((a, b) => b.createdAt - a.createdAt),
      }))
      .filter((g) => g.items.length > 0);
  }, [allPlaces, wishlistIds, destinations]);

  // Kế hoạch: trips not yet finished (upcoming + ongoing); ongoing shown first.
  const planTrips = useMemo(
    () =>
      myTrips
        .filter((t) => tripStatus(t, today) !== 'past')
        .sort((a, b) => {
          const oa = tripStatus(a, today) === 'ongoing' ? 0 : 1;
          const ob = tripStatus(b, today) === 'ongoing' ? 0 : 1;
          return oa - ob || a.startDate.localeCompare(b.startDate);
        }),
    [myTrips, today]
  );

  // Hành trình: trips that have started (ongoing + past) + orphan check-ins.
  const { routeTrips, orphanGroups } = useMemo(() => {
    const stops: RouteStop[] = myCheckins
      .map((c) => ({ place: placeById.get(c.placeId), createdAt: c.createdAt }))
      .filter((s): s is RouteStop => Boolean(s.place));

    const started = myTrips
      .filter((t) => tripStatus(t, today) !== 'upcoming')
      .map((trip) => {
        const start = dayStartMs(trip.startDate);
        const end = dayEndMs(trip.endDate);
        return { trip, stops: stops.filter((s) => s.createdAt >= start && s.createdAt <= end) };
      })
      .sort((a, b) => {
        const oa = tripStatus(a.trip, today) === 'ongoing' ? 0 : 1;
        const ob = tripStatus(b.trip, today) === 'ongoing' ? 0 : 1;
        return oa - ob || b.trip.endDate.localeCompare(a.trip.endDate);
      });

    const inAnyTrip = (ms: number) =>
      myTrips.some((t) => ms >= dayStartMs(t.startDate) && ms <= dayEndMs(t.endDate));
    const orphans = stops.filter((s) => !inAnyTrip(s.createdAt));

    return { routeTrips: started, orphanGroups: groupByDestination(orphans, destinations) };
  }, [myCheckins, myTrips, placeById, destinations, today]);

  const open = (p: FoodNote) => navigate(`/place/${p.id}`);

  const toggleTripPlace = async (trip: Trip, placeId: string) => {
    try {
      if (trip.placeIds.includes(placeId)) await trips.removePlaceFromTrip(trip.id, placeId);
      else await trips.addPlaceToTrip(trip.id, placeId);
      setMyTrips(await trips.getMyTrips());
    } catch {
      // best-effort; the dialog stays open so the user can retry
    }
  };

  const empty =
    view === 'wishlist'
      ? wishlistGroups.length === 0
      : view === 'plan'
        ? planTrips.length === 0
        : routeTrips.length === 0 && orphanGroups.length === 0;

  const tabs = [
    { key: 'wishlist', label: 'Muốn đi', icon: Bookmark },
    { key: 'plan', label: 'Kế hoạch', icon: CalendarDays },
    { key: 'route', label: 'Hành trình', icon: Footprints },
  ] as const;

  return (
    <div className="space-y-4">
      <ScreenHeader title="Chuyến của tôi" />

      <div className="flex gap-1 rounded-lg border border-border p-1">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setView(key)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-sm font-medium transition-colors',
              view === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {view === 'plan' && configured && (
        <Button className="w-full" onClick={() => navigate('/trips/new')}>
          <Plus className="h-4 w-4" /> Tạo chuyến mới
        </Button>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : !configured ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <Bookmark className="h-10 w-10" />
          <p>Đăng nhập để lên kế hoạch và lưu hành trình từng chuyến.</p>
        </div>
      ) : empty ? (
        <EmptyState view={view} />
      ) : view === 'wishlist' ? (
        wishlistGroups.map(({ destination, items }) => (
          <section key={destination.id} className="space-y-2">
            <h2 className="flex items-center gap-1.5 font-semibold">
              <MapPin className="h-4 w-4 text-primary" />
              {destination.name}
              <span className="text-sm font-normal text-muted-foreground">({items.length})</span>
            </h2>
            <div className="space-y-3">
              {items.map((note) => (
                <div key={note.id} className="space-y-1">
                  <NoteCard
                    note={note}
                    categoryName={categoryName(note.categoryId)}
                    locationName={destination.name}
                    ratingSummary={summaries[note.id]}
                    onOpen={open}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setAddingPlace(note)}
                  >
                    <Plus className="h-4 w-4" /> Thêm vào kế hoạch
                  </Button>
                </div>
              ))}
            </div>
          </section>
        ))
      ) : view === 'plan' ? (
        <div className="space-y-2">
          {planTrips.map((trip) => (
            <button
              key={trip.id}
              type="button"
              onClick={() => navigate(`/trips/${trip.id}`)}
              className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:bg-muted/50"
            >
              <CalendarDays className="h-5 w-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <h3 className="flex items-center gap-2 truncate font-semibold">
                  {trip.name || 'Chuyến không tên'}
                  {tripStatus(trip, today) === 'ongoing' ? (
                    <Badge variant="warning">Đang đi</Badge>
                  ) : (
                    <Badge variant="secondary">Sắp tới</Badge>
                  )}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {formatDateRange(trip.startDate, trip.endDate)} · {trip.placeIds.length} quán
                </p>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <>
          {routeTrips.map(({ trip, stops }) => (
            <TripRouteSection
              key={trip.id}
              trip={trip}
              stops={stops}
              ongoing={tripStatus(trip, today) === 'ongoing'}
              destinations={destinations}
              onOpen={open}
            />
          ))}
          {orphanGroups.length > 0 && (
            <>
              <h2 className="pt-2 text-sm font-medium text-muted-foreground">
                Check-in chưa thuộc chuyến nào
              </h2>
              {orphanGroups.map(({ destination, items }) => (
                <OrphanGroup key={destination.id} destination={destination} stops={items} onOpen={open} />
              ))}
            </>
          )}
        </>
      )}

      <Dialog
        open={Boolean(addingPlace)}
        onClose={() => setAddingPlace(null)}
        title="Thêm vào kế hoạch"
      >
        {addingPlace &&
          (planTrips.length === 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Chưa có chuyến sắp tới. Tạo một chuyến trước rồi thêm quán vào.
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
              {planTrips.map((trip) => {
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
                        inTrip ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
                      )}
                    >
                      {inTrip && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {trip.name || 'Chuyến không tên'}
                      </span>
                      <span className="block text-xs text-muted-foreground">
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
                <Plus className="h-4 w-4" /> Tạo chuyến mới
              </Button>
            </div>
          ))}
      </Dialog>
    </div>
  );
}

function EmptyState({ view }: { view: View }) {
  const Icon = view === 'plan' ? CalendarDays : view === 'route' ? Footprints : Bookmark;
  const text =
    view === 'wishlist'
      ? { title: 'Chưa có quán nào trong “Muốn đi”.', hint: 'Mở một quán và bấm “Muốn đi” để lưu cho chuyến tới.' }
      : view === 'plan'
        ? { title: 'Chưa có chuyến nào sắp tới.', hint: 'Tạo chuyến để chọn ngày và những quán sẽ đi.' }
        : { title: 'Chưa có hành trình nào.', hint: 'Check-in tại các quán để vẽ lại lộ trình.' };
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
      <Icon className="h-10 w-10" />
      <p>{text.title}</p>
      <p className="text-xs">{text.hint}</p>
    </div>
  );
}
