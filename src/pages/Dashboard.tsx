import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, UtensilsCrossed } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { NoteCard } from '@/components/NoteCard';
import { NoteDetailDialog } from '@/components/NoteDetailDialog';
import { useToast } from '@/components/Toast';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import * as db from '@/db/database';
import * as imageSync from '@/services/imageSync';
import { cn } from '@/lib/utils';
import { isNoteFailed, isNotePending, type Category, type FoodNote, type LocationAlbum } from '@/types';

type FilterKey = 'all' | 'not_visited' | 'visited' | 'pending' | 'failed';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'not_visited', label: 'Chưa đến' },
  { key: 'visited', label: 'Đã đến' },
  { key: 'pending', label: 'Chờ upload' },
  { key: 'failed', label: 'Upload lỗi' },
];

export function DashboardPage() {
  const { toast } = useToast();
  const online = useOnlineStatus();

  const [notes, setNotes] = useState<FoodNote[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<LocationAlbum[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selected, setSelected] = useState<FoodNote | null>(null);
  const [deleting, setDeleting] = useState<FoodNote | null>(null);

  const reload = useCallback(async () => {
    const [allNotes, allCategories, allLocations] = await Promise.all([
      db.getAllNotes(),
      db.getAllCategories(),
      db.getAllLocationAlbums(),
    ]);
    allNotes.sort((a, b) => b.createdAt - a.createdAt);
    setNotes(allNotes);
    setCategories(allCategories);
    setLocations(allLocations);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const categoryName = useCallback(
    (id: string) => categories.find((c) => c.id === id)?.name ?? 'Không rõ',
    [categories]
  );
  const locationName = useCallback(
    (id: string) => locations.find((l) => l.id === id)?.name ?? 'Không rõ',
    [locations]
  );

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return notes.filter((note) => {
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
  }, [notes, search, filter]);

  const handleDelete = async (note: FoodNote) => {
    await db.deleteNote(note.id);
    setDeleting(null);
    setSelected(null);
    toast('Đã xoá quán.', 'success');
    await reload();
  };

  const handleRetryImage = async (noteId: string, imageId: string) => {
    if (!online) {
      toast('Bạn đang offline. Hãy thử lại khi có mạng.', 'error');
      return;
    }
    const updated = await imageSync.retryImage(noteId, imageId);
    setSelected(updated);
    await reload();
    if (isNoteFailed(updated)) {
      toast('Upload vẫn lỗi. Kiểm tra mạng rồi thử lại.', 'error');
    } else if (!isNotePending(updated)) {
      toast('Đã upload ảnh thành công.', 'success');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Sổ tay Ăn uống</h1>
        <Link
          to="/add"
          aria-label="Thêm quán mới"
          className={cn(buttonVariants({ size: 'icon' }))}
        >
          <Plus className="h-5 w-5" />
        </Link>
      </div>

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
                : 'border-border bg-background text-muted-foreground'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <UtensilsCrossed className="h-10 w-10" />
          {notes.length === 0 ? (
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
          {visible.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              categoryName={categoryName(note.categoryId)}
              locationName={locationName(note.locationAlbumId)}
              onOpen={setSelected}
            />
          ))}
        </div>
      )}

      <NoteDetailDialog
        note={selected}
        categoryName={selected ? categoryName(selected.categoryId) : ''}
        locationName={selected ? locationName(selected.locationAlbumId) : ''}
        online={online}
        onClose={() => setSelected(null)}
        onDelete={setDeleting}
        onRetryImage={handleRetryImage}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Xoá quán?"
        description={`Xoá "${deleting?.placeName ?? ''}" và ảnh chờ upload trên máy. Ảnh đã upload lên ImageKit sẽ không bị xoá.`}
        confirmLabel="Xoá"
        onConfirm={() => deleting && void handleDelete(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
