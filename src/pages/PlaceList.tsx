import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Search, UtensilsCrossed } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteCard } from '@/components/NoteCard';
import * as places from '@/services/placesService';
import type { Category, FoodNote, LocationAlbum } from '@/types';

export function PlaceListPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [notes, setNotes] = useState<FoodNote[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [visible, cats, dests] = await Promise.all([
      places.getVisiblePlaces(),
      places.getCategories(),
      places.getLocationAlbums(),
    ]);
    setNotes(
      visible.filter((p) => p.locationAlbumId === id).sort((a, b) => b.createdAt - a.createdAt)
    );
    setCategories(cats);
    setDestinations(dests);
    setLoading(false);
  }, [id]);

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
      <ScreenHeader title={destinationName} />

      {/* Tap-to-search box: navigates to the dedicated search screen, keeping
          the destination context in the URL. */}
      <button
        type="button"
        onClick={() => navigate(`/destination/${id}/search`)}
        className="mb-3 flex w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-muted-foreground"
        aria-label={`Tìm quán ở ${destinationName}`}
      >
        <Search className="h-4 w-4" />
        Tìm quán ở {destinationName}…
      </button>

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : notes.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <UtensilsCrossed className="h-10 w-10" />
          <p>Chưa có quán nào ở {destinationName}.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notes.map((note) => (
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
