import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlaceCard } from '@/components/PlaceCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import type { Directory } from '@/hooks/useDirectory';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { placeTypeName } from '@/lib/placeTypes';
import type { FoodNote } from '@/types';

// Lazy: the trip code must not weigh on the first screen's bundle.
const PlaceTripDrawer = lazy(() =>
  import('@/features/trips/components/PlaceTripDrawer').then((m) => ({
    default: m.PlaceTripDrawer,
  }))
);

/** Short on purpose: people narrow a long list with the filters, not by scrolling. */
const PAGE = 10;

export interface PlaceCardListProps {
  directory: Directory;
  places: readonly FoodNote[];
  /** Runs before the place opens, e.g. to remember what was searched. */
  onOpen?: () => void;
}

/** Place cards with their two actions wired up; a long list arrives in pages. */
export function PlaceCardList({ directory, places, onOpen }: PlaceCardListProps) {
  const navigate = useNavigate();
  const { configured } = useAuth();
  const online = useOnlineStatus();
  const [limit, setLimit] = useState(PAGE);
  const [adding, setAdding] = useState<FoodNote | null>(null);
  /** Mounted on first use, then kept so it can animate shut. */
  const [drawerUsed, setDrawerUsed] = useState(false);
  const { data, summaries, savedIds, savingId, toggleSaved } = directory;
  if (!data) return null;

  return (
    <>
      <ul className="space-y-2.5">
        {places.slice(0, limit).map((place) => (
          <li key={place.id}>
            <PlaceCard
              place={place}
              typeName={placeTypeName(place.categoryId, data.categories)}
              destinationName={
                data.destinations.find((d) => d.id === place.locationAlbumId)?.name ??
                'Chưa gán điểm đến'
              }
              dishes={data.tags.filter((t) => place.tags.includes(t.id)).map((t) => t.name)}
              {...(summaries[place.id] ? { ratingSummary: summaries[place.id]! } : {})}
              visited={data.visitedIds.has(place.id)}
              saved={savedIds.has(place.id)}
              disabled={!online || savingId === place.id}
              onOpen={() => {
                onOpen?.();
                navigate(`/place/${place.id}`);
              }}
              {...(configured
                ? {
                    onToggleSaved: () => void toggleSaved(place),
                    onAddToTrip: () => {
                      setDrawerUsed(true);
                      setAdding(place);
                    },
                  }
                : {})}
            />
          </li>
        ))}
      </ul>
      {places.length > limit && (
        <Button variant="outline" className="w-full" onClick={() => setLimit((n) => n + PAGE)}>
          Xem thêm {Math.min(PAGE, places.length - limit)} địa điểm
        </Button>
      )}
      {drawerUsed && (
        <Suspense fallback={null}>
          <PlaceTripDrawer place={adding} onClose={() => setAdding(null)} />
        </Suspense>
      )}
    </>
  );
}

/** What a list of place cards looks like before it arrives. */
export function PlaceCardSkeletons() {
  return (
    <div className="space-y-2.5" aria-busy="true">
      <Skeleton className="h-[106px] w-full rounded-2xl" />
      <Skeleton className="h-[106px] w-full rounded-2xl" />
      <Skeleton className="h-[106px] w-full rounded-2xl" />
    </div>
  );
}
