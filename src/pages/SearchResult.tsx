import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteCard } from '@/components/NoteCard';
import { cn } from '@/lib/utils';
import * as places from '@/services/placesService';
import * as favorites from '@/services/favoritesService';
import * as reviews from '@/services/reviewsService';
import type { Category, FoodNote, LocationAlbum, RatingSummary } from '@/types';

export function SearchResultPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const navigate = useNavigate();

  const [results, setResults] = useState<FoodNote[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});
  const [favOnly, setFavOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [visible, cats, dests, favIds] = await Promise.all([
      places.getVisiblePlaces(),
      places.getCategories(),
      places.getLocationAlbums(),
      favorites.getMyFavoriteIds(),
    ]);
    const q = query.trim().toLowerCase();
    // Search is scoped to the chosen destination only.
    const matched = visible
      .filter((p) => p.locationAlbumId === id && p.placeName.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt);
    setResults(matched);
    setCategories(cats);
    setDestinations(dests);
    setFavoriteIds(favIds);
    setLoading(false);
    setSummaries(await reviews.getRatingSummaries(matched.map((n) => n.id)));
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

  const shown = useMemo(
    () => (favOnly ? results.filter((p) => favoriteIds.has(p.id)) : results),
    [results, favOnly, favoriteIds]
  );

  return (
    <div>
      <ScreenHeader title={`Kết quả: ${query}`} fallback={`/destination/${id}/search`} />
      <p className="mb-2 text-xs text-muted-foreground">
        Tìm trong {destinationName} · {shown.length} kết quả
      </p>

      <div className="mb-3 flex gap-2">
        {([
          { key: false, label: 'Liên quan' },
          { key: true, label: 'Yêu thích' },
        ] as const).map(({ key, label }) => (
          <button
            key={label}
            type="button"
            onClick={() => setFavOnly(key)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium',
              favOnly === key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tìm…</p>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <SearchX className="h-10 w-10" />
          <p>
            {favOnly
              ? 'Không có quán yêu thích nào khớp.'
              : `Không tìm thấy quán nào khớp “${query}” ở ${destinationName}.`}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {shown.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              categoryName={categoryName(note.categoryId)}
              locationName={destinationName}
              ratingSummary={summaries[note.id]}
              onOpen={(n) => navigate(`/place/${n.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
