import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, ChevronRight, Plus, Search, UtensilsCrossed } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NoteCard } from '@/components/NoteCard';
import { CardDestinations } from '@/components/CardDestinations';

const CurrentTripSection = lazy(() =>
  import('@/features/trips/components/CurrentTripSection').then((m) => ({
    default: m.CurrentTripSection,
  }))
);
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import { cn } from '@/lib/utils';
import {
  isNoteFailed,
  isNotePending,
  type Category,
  type FoodNote,
  type LocationAlbum,
  type RatingSummary,
} from '@/types';

type FilterKey = 'all' | 'not_visited' | 'visited' | 'pending' | 'failed';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'not_visited', label: 'Chưa đến' },
  { key: 'visited', label: 'Đã đến' },
  { key: 'pending', label: 'Chờ upload' },
  { key: 'failed', label: 'Upload lỗi' },
];

export function DashboardPage() {
  const navigate = useNavigate();

  const [myNotes, setMyNotes] = useState<FoodNote[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [visiblePlaces, setVisiblePlaces] = useState<FoodNote[]>([]);
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');

  const reload = useCallback(async () => {
    const [mine, cats, dests, visible] = await Promise.all([
      places.getMyNotes(),
      places.getCategories(),
      places.getLocationAlbums(),
      places.getVisiblePlaces(),
    ]);
    mine.sort((a, b) => b.createdAt - a.createdAt);
    setMyNotes(mine);
    setCategories(cats);
    setDestinations(dests);
    setVisiblePlaces(visible);
    setSummaries(await reviews.getRatingSummaries(mine.map((n) => n.id)));
  }, []);


  useEffect(() => {
    void reload();
  }, [reload]);

  const categoryName = useCallback(
    (id: string) => categories.find((c) => c.id === id)?.name ?? 'Không rõ',
    [categories]
  );
  const locationName = useCallback(
    (id: string) => destinations.find((l) => l.id === id)?.name ?? 'Không rõ',
    [destinations]
  );

  // Featured strip: only destinations that have at least one visible place.
  const featuredDestinations = useMemo(() => {
    const ids = new Set(visiblePlaces.map((p) => p.locationAlbumId).filter(Boolean));
    return destinations.filter((d) => ids.has(d.id));
  }, [destinations, visiblePlaces]);

  const visibleMine = useMemo(() => {
    const query = search.trim().toLowerCase();
    return myNotes.filter((note) => {
      if (query && !note.placeName.toLowerCase().includes(query)) return false;
      switch (filter) {
        case 'all':
          return true;
        case 'not_visited':
          return note.status === 'not_visited';
        case 'visited':
          return note.status === 'visited';
        case 'pending':
          return isNotePending(note);
        case 'failed':
          return isNoteFailed(note);
      }
    });
  }, [myNotes, search, filter]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Khám phá</h1>
        <Link to="/add" aria-label="Thêm quán mới" className={cn(buttonVariants({ size: 'icon' }))}>
          <Plus className="h-5 w-5" />
        </Link>
      </div>

      {/* Lazy: the trip code must not weigh on the first screen's bundle. */}
      <Suspense fallback={null}>
        <CurrentTripSection places={visiblePlaces} destinations={destinations} />
      </Suspense>

      {/* "Muốn đi" belongs here, not under Chuyến đi: you collect places long
          before a trip exists, and keep collecting after one ends. */}
      <Link
        to="/wishlist"
        className="flex items-center gap-3 rounded-2xl border border-border/70 bg-surface p-3.5 shadow-card transition-transform active:scale-[0.99] motion-reduce:active:scale-100"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Bookmark className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Muốn đi</span>
          <span className="block text-xs text-muted-foreground">
            Những quán bạn để dành cho lần tới
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>

      {featuredDestinations.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Xin chào! Bạn đang tìm quán ăn ở đâu?</h2>
            <button
              type="button"
              onClick={() => navigate('/destinations')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Tất cả địa điểm
            </button>
          </div>
          <CardDestinations
            destinations={featuredDestinations}
            onSelect={(destination) => navigate(`/destination/${destination.id}`)}
          />
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">Quán của tôi</h2>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Tìm theo tên quán…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Tìm theo tên quán"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={cn(
                'whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium',
                filter === key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-muted-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {visibleMine.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
            <UtensilsCrossed className="h-10 w-10" />
            {myNotes.length === 0 ? (
              <>
                <p>Chưa có quán nào trong sổ tay.</p>
                <Link to="/add" className="text-sm font-medium text-primary underline">
                  Thêm quán đầu tiên
                </Link>
              </>
            ) : (
              <p>Không tìm thấy quán phù hợp.</p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {visibleMine.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                categoryName={categoryName(note.categoryId)}
                locationName={locationName(note.locationAlbumId)}
                ratingSummary={summaries[note.id]}
                onOpen={(n) => navigate(`/place/${n.id}`)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
