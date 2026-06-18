import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { CardDestinations } from '@/components/CardDestinations';
import * as places from '@/services/placesService';
import type { FoodNote, LocationAlbum } from '@/types';

export function SearchInputPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [visible, setVisible] = useState<FoodNote[]>([]);

  useEffect(() => {
    void Promise.all([places.getLocationAlbums(), places.getVisiblePlaces()]).then(
      ([dests, vis]) => {
        setDestinations(dests);
        setVisible(vis);
      }
    );
  }, []);

  const destinationName = destinations.find((d) => d.id === id)?.name ?? 'Điểm đến';

  // Section 2 strip: destinations that have at least one visible place.
  const featured = useMemo(() => {
    const ids = new Set(visible.map((p) => p.locationAlbumId).filter(Boolean));
    return destinations.filter((d) => ids.has(d.id));
  }, [destinations, visible]);

  const submit = () => {
    const q = query.trim();
    if (!q) return;
    navigate(`/destination/${id}/results?q=${encodeURIComponent(q)}`);
  };

  return (
    <div>
      <ScreenHeader title="Tìm kiếm" fallback={`/destination/${id}`} />

      <div className="flex gap-2">
        <Input
          placeholder={`Tìm quán ở ${destinationName}…`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && submit()}
          aria-label="Từ khoá tìm kiếm"
          autoFocus
        />
        <Button size="icon" aria-label="Tìm" onClick={submit}>
          <Search className="h-5 w-5" />
        </Button>
      </div>

      {featured.length > 0 && (
        <section className="mt-5 space-y-2">
          <h2 className="font-semibold">Điểm đến khác</h2>
          <CardDestinations
            destinations={featured}
            onSelect={(destination) => navigate(`/destination/${destination.id}`)}
          />
        </section>
      )}
    </div>
  );
}
