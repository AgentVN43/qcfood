import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LayoutGrid, List, SearchX } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteCard } from '@/components/NoteCard';
import { cn } from '@/lib/utils';
import { isWorthRevisiting, matchesQuery } from '@/lib/placeSearch';
import { getThumbnailUrl } from '@/services/imageUpload';
import * as places from '@/services/placesService';
import * as favorites from '@/services/favoritesService';
import * as reviews from '@/services/reviewsService';
import type { Category, FoodNote, LocationAlbum, RatingSummary } from '@/types';

type Scope = 'all' | 'favorite' | 'revisit';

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
  const [scope, setScope] = useState<Scope>('all');
  const [grid, setGrid] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [visible, cats, dests, allTags, favIds] = await Promise.all([
      places.getVisiblePlaces(),
      places.getCategories(),
      places.getLocationAlbums(),
      places.getTags(),
      favorites.getMyFavoriteIds(),
    ]);
    const destinationLabel = dests.find((d) => d.id === id)?.name ?? '';
    const tagName = (tagId: string) => allTags.find((t) => t.id === tagId)?.name ?? '';
    // Still scoped to the chosen destination, but a place now matches on its
    // note, category and tags too — the "I forgot the name" case.
    const matched = visible
      .filter(
        (p) =>
          p.locationAlbumId === id &&
          matchesQuery(p, query, {
            destinationName: destinationLabel,
            categoryName: cats.find((c) => c.id === p.categoryId)?.name ?? '',
            tagNames: p.tags.map(tagName).filter(Boolean),
          })
      )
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

  const shown = useMemo(() => {
    if (scope === 'favorite') return results.filter((p) => favoriteIds.has(p.id));
    if (scope === 'revisit') return results.filter((p) => isWorthRevisiting(p, summaries[p.id]));
    return results;
  }, [results, scope, favoriteIds, summaries]);

  return (
    <div>
      <ScreenHeader title={`Kết quả: ${query}`} fallback={`/destination/${id}/search`} />
      <p className="mb-2 text-xs text-muted-foreground">
        Tìm trong {destinationName} · {shown.length} kết quả
      </p>

      <div className="mb-3 flex items-center gap-2">
        <div className="flex flex-1 flex-wrap gap-1.5">
          {([
            { key: 'all', label: 'Liên quan' },
            { key: 'favorite', label: 'Yêu thích' },
            { key: 'revisit', label: 'Đáng quay lại' },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={scope === key}
              onClick={() => setScope(key)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium',
                scope === key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-muted-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={grid}
          aria-label={grid ? 'Xem dạng danh sách' : 'Xem dạng lưới ảnh'}
          onClick={() => setGrid((v) => !v)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted-foreground"
        >
          {grid ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tìm…</p>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <SearchX className="h-10 w-10" />
          <p>
            {scope === 'favorite'
              ? 'Không có quán yêu thích nào khớp.'
              : scope === 'revisit'
                ? 'Chưa có quán nào được chấm từ 70% trở lên.'
                : `Không tìm thấy quán nào khớp “${query}” ở ${destinationName}.`}
          </p>
        </div>
      ) : (
        <div className={cn(grid ? 'grid grid-cols-2 gap-2' : 'space-y-2')}>
          {grid
            ? shown.map((note) => {
                const cover = note.images.find((i) => i.uploaded)?.uploaded;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => navigate(`/place/${note.id}`)}
                    className="overflow-hidden rounded-2xl border border-border/70 bg-surface text-left shadow-card"
                  >
                    <span className="block aspect-square w-full bg-surface-subtle">
                      {cover ? (
                        <img
                          src={getThumbnailUrl(cover.url)}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                          Chưa có ảnh
                        </span>
                      )}
                    </span>
                    <span className="block p-2.5">
                      <span className="block truncate text-sm font-semibold">{note.placeName}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {note.categoryId ? categoryName(note.categoryId) : 'Địa điểm'}
                      </span>
                    </span>
                  </button>
                );
              })
            : shown.map((note) => (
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
