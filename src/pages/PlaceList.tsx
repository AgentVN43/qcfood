import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Plus, Search } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { FilterButton } from '@/components/FilterButton';
import { PlaceCardList, PlaceCardSkeletons } from '@/components/PlaceCardList';
import {
  ActiveFilterChips,
  activeFilters,
  GroupChips,
  useFilterOptions,
} from '@/components/PlaceFilterBar';
import { HERO_BUTTON } from '@/components/PlaceHero';
import { Button, buttonVariants } from '@/components/ui/button';
import { useDirectory } from '@/hooks/useDirectory';
import { useGoBack } from '@/hooks/useGoBack';
import { countFilters, matchesFilters, NO_FILTERS, withGroups } from '@/lib/placeFilter';

/** One destination and everything in it, laid out as SCR-05 of the prototype. */
export function PlaceListPage() {
  const { id = '' } = useParams<{ id: string }>();
  const goBack = useGoBack('/');
  const directory = useDirectory();
  const { data, failed, reload } = directory;
  const [filters, setFilters] = useState(NO_FILTERS);

  const here = useMemo(
    () => (data?.places ?? []).filter((p) => p.locationAlbumId === id),
    [data, id]
  );
  const options = useFilterOptions(here, data?.categories ?? [], data?.tags ?? []);
  const shown = useMemo(() => here.filter((p) => matchesFilters(p, filters)), [here, filters]);
  const visitedCount = here.filter((p) => data?.visitedIds.has(p.id)).length;

  const destination = data?.destinations.find((d) => d.id === id);
  const name = destination?.name ?? 'Điểm đến';

  return (
    <div className="space-y-3">
      <header className="relative -mx-4 -mt-4 flex h-[200px] flex-col justify-between overflow-hidden bg-gradient-to-br from-primary to-primary-hover px-4 py-3 text-white">
        {destination?.imageUrl && (
          <>
            <img
              src={destination.imageUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/75 to-transparent" />
          </>
        )}
        <div className="relative flex justify-between">
          <button type="button" aria-label="Quay lại" onClick={goBack} className={HERO_BUTTON}>
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link to={`/search?dest=${id}`} aria-label={`Tìm trong ${name}`} className={HERO_BUTTON}>
            <Search className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
        <div className="relative">
          <h1 className="truncate text-2xl font-bold leading-tight tracking-tight drop-shadow-md">
            {name}
          </h1>
          {data && (
            <p className="tabular mt-0.5 text-sm text-white/90">
              {here.length} địa điểm
              {visitedCount > 0 && ` · bạn đã đến ${visitedCount}`}
            </p>
          )}
        </div>
      </header>

      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">
          {countFilters(filters) > 0 ? 'Địa điểm phù hợp' : 'Tất cả địa điểm'}
          {data && <span className="tabular"> ({shown.length})</span>}
        </h2>
        {here.length > 0 && (
          <FilterButton options={options} filters={filters} onApply={setFilters} />
        )}
      </div>
      <GroupChips
        options={options.groups}
        value={filters.groups}
        onChange={(groups) => setFilters((f) => withGroups(f, groups))}
      />
      <ActiveFilterChips
        items={activeFilters(filters, options, setFilters)}
        onClear={() => setFilters(NO_FILTERS)}
      />

      {failed ? (
        <EmptyState
          icon={MapPin}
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
      ) : here.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title={`Chưa có địa điểm nào ở ${name}`}
          description="Thêm nơi đầu tiên từ link Google Maps hoặc nhập tay."
          action={
            <Link to="/add" className={buttonVariants()}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Thêm địa điểm
            </Link>
          }
        />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="Không có địa điểm khớp bộ lọc"
          action={
            <Button variant="outline" onClick={() => setFilters(NO_FILTERS)}>
              Xoá lọc
            </Button>
          }
        />
      ) : (
        <PlaceCardList directory={directory} places={shown} />
      )}
    </div>
  );
}
