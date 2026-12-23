import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, Compass, MapPin, Plus, Search } from 'lucide-react';
import { CardDestinations } from '@/components/CardDestinations';
import { EmptyState } from '@/components/EmptyState';
import { PlaceCardList, PlaceCardSkeletons } from '@/components/PlaceCardList';
import { GroupChips, useFilterOptions } from '@/components/PlaceFilterBar';
import { Button } from '@/components/ui/button';
import { TravelFab } from '@/features/trips/components/TravelFab';
import { useDirectory } from '@/hooks/useDirectory';
import { matchesFilters, NO_FILTERS } from '@/lib/placeFilter';
import type { TravelCategoryId } from '@/lib/travelCategories';

const CurrentTripSection = lazy(() =>
  import('@/features/trips/components/CurrentTripSection').then((m) => ({
    default: m.CurrentTripSection,
  }))
);

const LINK =
  'inline-flex min-h-10 shrink-0 items-center text-xs font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/**
 * «Khám phá», laid out as SCR-02 of the prototype: which destination, search,
 * groups, the destinations, then the places. Choosing a group folds away what is
 * in between, so the tap visibly changes the list instead of something off screen.
 */
export function DashboardPage() {
  const navigate = useNavigate();
  const directory = useDirectory();
  const { data, failed, reload } = directory;
  // In the URL, so coming back from a place keeps the destination.
  const [searchParams, setSearchParams] = useSearchParams();
  const [groups, setGroups] = useState<TravelCategoryId[]>([]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const { locationAlbumId: id } of data?.places ?? []) {
      if (id) map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [data]);

  // A destination that has no places, or is gone, reads as "all of them".
  const wantedDestination = searchParams.get('dest') ?? '';
  const destinationId = counts.has(wantedDestination) ? wantedDestination : '';
  const featured = data?.destinations.filter((d) => counts.has(d.id)) ?? [];
  const destination = featured.find((d) => d.id === destinationId);

  const here = useMemo(
    () => (data?.places ?? []).filter((p) => !destinationId || p.locationAlbumId === destinationId),
    [data, destinationId]
  );
  const options = useFilterOptions(here, data?.categories ?? [], data?.tags ?? []);
  // A group chosen for one destination may not exist in the next.
  const activeGroups = groups.filter((g) => options.groups.some((o) => o.id === g));
  const shown = here.filter((p) => matchesFilters(p, { ...NO_FILTERS, groups: activeGroups }));

  return (
    <div className="space-y-4 pb-10">
      <h1 className="sr-only">Khám phá</h1>

      <label className="relative block w-fit max-w-full">
        <span className="block text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          Đang khám phá
        </span>
        <span className="flex items-center gap-1.5 text-xl font-bold">
          <MapPin className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <select
            value={destinationId}
            onChange={(e) =>
              setSearchParams(e.target.value ? { dest: e.target.value } : {}, { replace: true })
            }
            className="h-10 min-w-0 max-w-full appearance-none truncate rounded-lg bg-transparent pr-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <option value="">Tất cả điểm đến</option>
            {featured.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute bottom-2.5 right-0 h-5 w-5 text-muted-foreground"
            aria-hidden="true"
          />
        </span>
      </label>

      <Link
        to={destinationId ? `/search?dest=${destinationId}` : '/search'}
        className="flex h-12 items-center gap-2.5 rounded-2xl border border-border-strong bg-surface px-3.5 text-sm text-muted-foreground shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Tìm địa điểm, món ngon, chỗ ở…</span>
        <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary">
          Lọc
        </span>
      </Link>

      <GroupChips options={options.groups} value={activeGroups} onChange={setGroups} />

      {activeGroups.length === 0 && (
        <>
          <Suspense fallback={null}>
            <CurrentTripSection
              places={data?.places ?? []}
              destinations={data?.destinations ?? []}
            />
          </Suspense>

          {featured.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold">Bạn đang lên kế hoạch đi đâu?</h2>
                <Link to="/destinations" className={LINK}>
                  Tất cả
                </Link>
              </div>
              <CardDestinations
                destinations={featured}
                counts={counts}
                onSelect={(d) => navigate(`/destination/${d.id}`)}
              />
            </section>
          )}
        </>
      )}

      <section className="space-y-2.5">
        <div className="flex min-h-10 items-center justify-between gap-2">
          <h2 className="min-w-0 truncate font-bold">
            {destination ? `Địa điểm tại ${destination.name}` : 'Địa điểm mới nhất'}
            {data && (
              <span className="tabular font-normal text-muted-foreground"> ({shown.length})</span>
            )}
          </h2>
          {destination && (
            <Link to={`/destination/${destination.id}`} className={LINK}>
              Xem điểm đến
            </Link>
          )}
        </div>
        {failed ? (
          <EmptyState
            icon={Compass}
            title="Không tải được địa điểm"
            description="Kiểm tra kết nối mạng rồi thử lại."
            action={
              <Button variant="outline" onClick={reload}>
                Thử lại
              </Button>
            }
          />
        ) : !data ? (
          <PlaceCardSkeletons />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="Chưa có địa điểm nào"
            description="Dán link Google Maps hoặc nhập tay để thêm nơi đầu tiên."
            action={
              <Button onClick={() => navigate('/add')}>
                <Plus className="h-4 w-4" /> Thêm địa điểm đầu tiên
              </Button>
            }
          />
        ) : (
          <PlaceCardList directory={directory} places={shown} />
        )}
      </section>

      <TravelFab label="Thêm địa điểm" onPress={() => navigate('/add')} />
    </div>
  );
}
