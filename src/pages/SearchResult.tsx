import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteCard } from '@/components/NoteCard';
import * as places from '@/services/placesService';
import type { Category, FoodNote, LocationAlbum } from '@/types';

export function SearchResultPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const navigate = useNavigate();

  const [results, setResults] = useState<FoodNote[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [visible, cats, dests] = await Promise.all([
      places.getVisiblePlaces(),
      places.getCategories(),
      places.getLocationAlbums(),
    ]);
    const q = query.trim().toLowerCase();
    // Search is scoped to the chosen destination only.
    setResults(
      visible
        .filter((p) => p.locationAlbumId === id && p.placeName.toLowerCase().includes(q))
        .sort((a, b) => b.createdAt - a.createdAt)
    );
    setCategories(cats);
    setDestinations(dests);
    setLoading(false);
  }, [id, query]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const destinationName = useMemo(
    () => destinations.find((d) => d.id === id)?.name ?? 'Điểm đến',
    [destinations, id]
  );
  const categoryName = useCallback(
    (cid: string) => categories.find((c) => c.id === cid)?.name ?? 'Không rõ',
    [categories]
  );

  return (
    <div>
      <ScreenHeader title={`Kết quả: ${query}`} fallback={`/destination/${id}/search`} />
      <p className="mb-3 text-xs text-muted-foreground">
        Tìm trong {destinationName} · {results.length} kết quả
      </p>

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tìm…</p>
      ) : results.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <SearchX className="h-10 w-10" />
          <p>Không tìm thấy quán nào khớp “{query}” ở {destinationName}.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {results.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              categoryName={categoryName(note.categoryId)}
              locationName={destinationName}
              onOpen={(n) => navigate(`/place/${n.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
