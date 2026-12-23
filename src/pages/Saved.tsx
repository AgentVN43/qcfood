import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Footprints } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { PlaceRow } from '@/components/PlaceRow';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import { localIso, longDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { isMarkedVisitedByOwner, visitsOf, type Visit } from '@/lib/visited';
import * as checkins from '@/services/checkinsService';
import * as places from '@/services/placesService';
import type { LocationAlbum } from '@/types';
import { WishlistPanel } from './Wishlist';

/** «Đã đến»: the personal history, so a good place can be found again. */
function VisitedPanel() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [visits, setVisits] = useState<Visit[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let cancelled = false;
    Promise.all([places.getVisiblePlaces(), checkins.getMyCheckins(), places.getLocationAlbums()])
      .then(([visible, mine, dests]) => {
        if (cancelled) return;
        setVisits(visitsOf(visible, mine, userId));
        setDestinations(dests);
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Only destinations with something in them: a chip that leads to an empty
  // list is a tap spent on nothing.
  const visitedDestinations = useMemo(() => {
    const ids = new Set(visits.map((v) => v.place.locationAlbumId));
    return destinations.filter((d) => ids.has(d.id));
  }, [visits, destinations]);

  if (state === 'loading') {
    return (
      <div className="space-y-2" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (state === 'failed') {
    return (
      <EmptyState
        icon={Footprints}
        title="Không tải được những nơi đã đến"
        description="Kiểm tra kết nối mạng rồi mở lại màn hình này."
      />
    );
  }
  if (visits.length === 0) {
    return (
      <EmptyState
        icon={Footprints}
        title="Chưa đánh dấu nơi nào đã đến"
        description="Bấm “Đã đến” ở trang quán hoặc ngay trong lịch trình của chuyến."
        action={
          <Link to="/" className={buttonVariants({ variant: 'outline' })}>
            Khám phá quán
          </Link>
        }
      />
    );
  }

  const shown = filter ? visits.filter((v) => v.place.locationAlbumId === filter) : visits;

  return (
    <div className="space-y-3">
      {visitedDestinations.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[{ id: null, name: 'Tất cả' }, ...visitedDestinations].map((d) => (
            <button
              key={d.id ?? 'all'}
              type="button"
              aria-pressed={filter === d.id}
              onClick={() => setFilter(d.id)}
              className={cn(
                'h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium',
                filter === d.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-muted-foreground'
              )}
            >
              {d.name}
            </button>
          ))}
        </div>
      )}

      <ul className="space-y-2">
        {shown.map(({ place, visitedAt }) => {
          const where = destinations.find((d) => d.id === place.locationAlbumId)?.name;
          const when = visitedAt === null ? null : longDate(localIso(new Date(visitedAt)));
          // The note and score belong to whoever wrote the place, so they are
          // only "yours" on a place you own.
          const mine = isMarkedVisitedByOwner(place, userId);
          return (
            <li key={place.id}>
              <PlaceRow
                place={place}
                title={place.placeName}
                subtitle={
                  [where, when, mine ? place.personalNote : null].filter(Boolean).join(' · ') ||
                  'Đã đến'
                }
                onClick={() => navigate(`/place/${place.id}`)}
                {...(mine && place.revisitScore !== null
                  ? { trailing: <Badge variant="success">{place.revisitScore} điểm</Badge> }
                  : {})}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * «Đã lưu»: the personal side of the notebook — where to go next, and where you
 * have been. No trip is needed for either.
 */
export function SavedPage() {
  const { configured } = useAuth();
  const [searchParams] = useSearchParams();
  const showVisited = searchParams.get('tab') === 'visited';

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Đã lưu</h1>
      <Tabs
        label="Nhóm địa điểm đã lưu"
        items={[
          { value: 'wishlist', label: 'Muốn đi' },
          { value: 'visited', label: 'Đã đến' },
        ]}
      />
      {!configured ? (
        <EmptyState icon={Footprints} title="Đăng nhập để xem những nơi bạn đã lưu" />
      ) : showVisited ? (
        <VisitedPanel />
      ) : (
        <WishlistPanel />
      )}
    </div>
  );
}
