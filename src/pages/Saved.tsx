import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, Footprints, Plus } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { PlaceThumb } from '@/components/PlaceThumb';
import { SavedPlaceCard } from '@/components/SavedPlaceCard';
import { useToast } from '@/components/Toast';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { PlaceTripDrawer } from '@/features/trips/components/PlaceTripDrawer';
import { useAuth } from '@/hooks/useAuth';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { localIso, longDate } from '@/lib/format';
import { placeGroup, placeTypeName } from '@/lib/placeTypes';
import { travelCategory } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';
import { isMarkedVisitedBy, visitsOf, type Visit } from '@/lib/visited';
import * as checkins from '@/services/checkinsService';
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import * as wishlist from '@/services/wishlistService';
import type { Category, FoodNote, LocationAlbum, RatingSummary, Tag } from '@/types';

interface SavedData {
  /** Kept as loaded: un-saving a place leaves its card there to undo. */
  wanted: FoodNote[];
  visits: Visit[];
  destinations: LocationAlbum[];
  categories: Category[];
  tags: Tag[];
}

/** «Đã đến»: one card per place, with the reader's own note in full. */
function VisitedCard({
  visit: { place, visitedAt },
  destinationName,
  userId,
  onOpen,
}: {
  visit: Visit;
  destinationName: string;
  userId: string | null;
  onOpen: () => void;
}) {
  const group = travelCategory(placeGroup(place.categoryId));
  const when = visitedAt === null ? null : longDate(localIso(new Date(visitedAt)));
  // The note is always the reader's own; the score on the place is its adder's.
  const score = isMarkedVisitedBy(place, userId) ? place.revisitScore : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="block w-full rounded-2xl border border-border/70 bg-surface p-3 text-left shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span className="flex items-center gap-2.5">
        <PlaceThumb
          place={place}
          fallbackIcon={group.icon}
          fallbackClassName={cn(group.soft, group.text)}
          className="h-[52px] w-[52px]"
        />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-bold">{place.placeName}</span>
          <span className="tabular block truncate text-xs text-muted-foreground">
            {[destinationName, when].filter(Boolean).join(' · ')}
          </span>
          {score !== null && (
            <Badge variant="success" className="mt-1">
              Bạn chấm {score} điểm quay lại
            </Badge>
          )}
        </span>
      </span>
      {place.personalNote && (
        <span className="mt-2 block whitespace-pre-line break-words rounded-lg border-l-[3px] border-primary bg-surface-subtle px-2.5 py-1.5 text-xs text-foreground-soft">
          {place.personalNote}
        </span>
      )}
    </button>
  );
}

/**
 * «Đã lưu»: the personal side of the notebook — where to go next, and where you
 * have been. No trip is needed for either; a place can be sent to one from here,
 * never the other way round. Laid out as SCR-14 of the prototype.
 */
export function SavedPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { configured, user } = useAuth();
  const userId = user?.id ?? null;
  const online = useOnlineStatus();
  const [searchParams] = useSearchParams();
  const showVisited = searchParams.get('tab') === 'visited';

  const [data, setData] = useState<SavedData | null>(null);
  const [failed, setFailed] = useState(false);
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});
  const [filter, setFilter] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState<FoodNote | null>(null);

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    Promise.all([
      places.getVisiblePlaces(),
      wishlist.getMyWishlistIds(),
      checkins.getMyCheckins(),
      places.getLocationAlbums(),
      places.getCategories(),
      // Only names on a card, so it must not take the screen down.
      places.getTags().catch(() => []),
    ])
      .then(([visible, ids, mine, destinations, categories, tags]) => {
        if (cancelled) return;
        const wanted = visible
          .filter((p) => ids.has(p.id))
          .sort((a, b) => b.createdAt - a.createdAt);
        // Counted from what can be shown: a saved place may since be private.
        setSavedIds(new Set(wanted.map((p) => p.id)));
        setData({ wanted, visits: visitsOf(visible, mine, userId), destinations, categories, tags });
        setFailed(false);
        reviews
          .getRatingSummaries(wanted.map((p) => p.id))
          .then((next) => !cancelled && setSummaries(next))
          .catch(() => undefined);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [configured, userId]);

  const visitedIds = useMemo(() => new Set(data?.visits.map((v) => v.place.id)), [data]);
  const destinationName = (id: string) =>
    data?.destinations.find((d) => d.id === id)?.name ?? 'Chưa gán điểm đến';

  const listed = showVisited ? data?.visits.map((v) => v.place) : data?.wanted;
  // Only destinations with something in them: a chip that leads to an empty
  // list is a tap spent on nothing.
  const here = new Set(listed?.map((p) => p.locationAlbumId));
  const chips = data?.destinations.filter((d) => here.has(d.id)) ?? [];
  // The two tabs hold different destinations, so one's filter may not fit the other.
  const activeFilter = filter !== null && here.has(filter) ? filter : null;
  const matches = (place: FoodNote) =>
    activeFilter === null || place.locationAlbumId === activeFilter;

  const toggleSaved = async (place: FoodNote) => {
    const next = !savedIds.has(place.id);
    setBusyId(place.id);
    try {
      if (next) await wishlist.addToWishlist(place.id);
      else await wishlist.removeFromWishlist(place.id);
      setSavedIds((current) => {
        const ids = new Set(current);
        if (next) ids.add(place.id);
        else ids.delete(place.id);
        return ids;
      });
      toast(next ? 'Đã lưu vào “Muốn đi”.' : 'Đã bỏ lưu. Bấm lại để lưu tiếp.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được thay đổi.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const explore = (
    <Link to="/" className={buttonVariants({ variant: 'outline' })}>
      Khám phá địa điểm
    </Link>
  );

  const body = () => {
    if (!configured) {
      return <EmptyState icon={Bookmark} title="Đăng nhập để xem những nơi bạn đã lưu" />;
    }
    if (failed) {
      return (
        <EmptyState
          icon={Bookmark}
          title="Không tải được danh sách đã lưu"
          description="Kiểm tra kết nối mạng rồi mở lại màn hình này."
        />
      );
    }
    if (!data) {
      return (
        <div className="space-y-2.5" aria-busy="true">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      );
    }
    if (listed?.length === 0) {
      return showVisited ? (
        <EmptyState
          icon={Footprints}
          title="Chưa đánh dấu nơi nào đã đến"
          description="Bấm “Đã đến” ở trang địa điểm hoặc ngay trong lịch trình của chuyến."
          action={explore}
        />
      ) : (
        <EmptyState
          icon={Bookmark}
          title="Chưa có nơi nào trong “Muốn đi”"
          description="Mở một địa điểm và bấm “Muốn đi” để lưu lại cho sau này."
          action={explore}
        />
      );
    }
    return (
      <>
        {chips.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {[{ id: null, name: 'Tất cả' }, ...chips].map((d) => (
              <button
                key={d.id ?? 'all'}
                type="button"
                aria-pressed={activeFilter === d.id}
                onClick={() => setFilter(d.id)}
                className={cn(
                  'h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium',
                  activeFilter === d.id
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-muted-foreground'
                )}
              >
                {d.name}
              </button>
            ))}
          </div>
        )}
        <ul className="space-y-2.5">
          {showVisited
            ? data.visits
                .filter((v) => matches(v.place))
                .map((visit) => (
                  <li key={visit.place.id}>
                    <VisitedCard
                      visit={visit}
                      destinationName={destinationName(visit.place.locationAlbumId)}
                      userId={userId}
                      onOpen={() => navigate(`/place/${visit.place.id}`)}
                    />
                  </li>
                ))
            : data.wanted.filter(matches).map((place) => (
                <li key={place.id}>
                  <SavedPlaceCard
                    place={place}
                    typeName={placeTypeName(place.categoryId, data.categories)}
                    destinationName={destinationName(place.locationAlbumId)}
                    dishes={data.tags.filter((t) => place.tags.includes(t.id)).map((t) => t.name)}
                    {...(summaries[place.id] ? { ratingSummary: summaries[place.id]! } : {})}
                    visited={visitedIds.has(place.id)}
                    saved={savedIds.has(place.id)}
                    disabled={!online || busyId === place.id}
                    onOpen={() => navigate(`/place/${place.id}`)}
                    onToggleSaved={() => void toggleSaved(place)}
                    onAddToTrip={() => setAdding(place)}
                  />
                </li>
              ))}
        </ul>
      </>
    );
  };

  return (
    <div className="space-y-3.5">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold">Đã lưu</h1>
          <p className="truncate text-xs text-muted-foreground">Nơi muốn đi và những nơi đã đến</p>
        </div>
        <Link to="/add" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Thêm mới
        </Link>
      </header>
      <Tabs
        variant="segmented"
        label="Nhóm địa điểm đã lưu"
        items={[
          {
            value: 'wishlist',
            label: 'Muốn đi',
            icon: Bookmark,
            ...(data ? { count: savedIds.size } : {}),
          },
          {
            value: 'visited',
            label: 'Đã đến',
            icon: Footprints,
            ...(data ? { count: data.visits.length } : {}),
          },
        ]}
      />
      {body()}
      <PlaceTripDrawer place={adding} onClose={() => setAdding(null)} />
    </div>
  );
}
