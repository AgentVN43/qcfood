import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { LoadFailed } from '@/components/LoadFailed';
import { SearchInput } from '@/components/ui/search-input';
import { Skeleton } from '@/components/ui/skeleton';
import { byPlaceCount, countByDestination } from '@/lib/destinations';
import { normalize } from '@/lib/placeSearch';
import * as places from '@/services/placesService';
import type { FoodNote, LocationAlbum } from '@/types';

export function DestinationListPage() {
  const navigate = useNavigate();

  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [visiblePlaces, setVisiblePlaces] = useState<FoodNote[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    setFailed(false);
    try {
      const [dests, visible] = await Promise.all([
        places.getLocationAlbums(),
        places.getVisiblePlaces(),
      ]);
      setDestinations(dests);
      setVisiblePlaces(visible);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const counts = useMemo(() => countByDestination(visiblePlaces), [visiblePlaces]);
  const filteredDestinations = useMemo(() => {
    const needle = normalize(search);
    return byPlaceCount(destinations, counts).filter((d) => normalize(d.name).includes(needle));
  }, [destinations, counts, search]);

  return (
    <div className="space-y-4">
      <ScreenHeader title="Tất cả điểm đến" />

      <SearchInput label="Tìm điểm đến" value={search} onChange={setSearch} />

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-busy="true">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-36 w-full rounded-2xl" />
        </div>
      ) : failed ? (
        <LoadFailed what="điểm đến" onRetry={() => void reload()} />
      ) : filteredDestinations.length === 0 ? (
        <EmptyState icon={MapPin} title="Không tìm thấy điểm đến phù hợp" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {filteredDestinations.map((destination) => {
            const count = counts.get(destination.id) ?? 0;
            return (
              <button
                key={destination.id}
                type="button"
                onClick={() => navigate(`/destination/${destination.id}`)}
                className="group relative flex h-36 w-full flex-col justify-end overflow-hidden rounded-2xl border border-border/70 bg-muted text-left shadow-card transition-all duration-300 hover:border-primary hover:shadow-md"
                data-testid="destination-grid-item"
              >
                {destination.imageUrl ? (
                  <img
                    src={destination.imageUrl}
                    alt={destination.name}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/10 to-muted text-muted-foreground group-hover:from-primary/20">
                    <MapPin className="h-8 w-8 text-primary/60 transition-transform duration-300 group-hover:scale-110" />
                  </div>
                )}
                {/* Lớp overlay gradient phủ trên ảnh giúp hiển thị chữ rõ hơn */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                <div className="relative z-10 p-3 text-white">
                  <h3 className="text-sm font-bold leading-tight group-hover:text-primary-foreground">
                    {destination.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-white/80">
                    {count > 0 ? `${count} địa điểm` : 'Chưa có địa điểm'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
