import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Search, SlidersHorizontal, UtensilsCrossed } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteCard } from '@/components/NoteCard';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import * as places from '@/services/placesService';
import { MEAL_TIMES, type Category, type FoodNote, type LocationAlbum } from '@/types';

function chipClass(active: boolean) {
  return cn(
    'whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium',
    active
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-border bg-background text-muted-foreground'
  );
}

interface FilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  category: string;
  meal: string;
  onApply: (category: string, meal: string) => void;
}

function FilterDrawer({ open, onOpenChange, categories, category, meal, onApply }: FilterDrawerProps) {
  const [draftCat, setDraftCat] = useState(category);
  const [draftMeal, setDraftMeal] = useState(meal);

  // Sync draft from applied values each time the drawer opens.
  useEffect(() => {
    if (open) {
      setDraftCat(category);
      setDraftMeal(meal);
    }
  }, [open, category, meal]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Bộ lọc</DrawerTitle>
        </DrawerHeader>
        <div className="space-y-4 px-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">Loại quán</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setDraftCat('all')} className={chipClass(draftCat === 'all')}>
                Mọi loại
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setDraftCat(cat.id)}
                  className={chipClass(draftCat === cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Bữa</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setDraftMeal('all')} className={chipClass(draftMeal === 'all')}>
                Mọi bữa
              </button>
              {MEAL_TIMES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDraftMeal(m.id)}
                  className={chipClass(draftMeal === m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <DrawerFooter>
          <Button
            onClick={() => {
              onApply(draftCat, draftMeal);
              onOpenChange(false);
            }}
          >
            Áp dụng
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              onApply('all', 'all');
              onOpenChange(false);
            }}
          >
            Xoá lọc
          </Button>
          <DrawerClose asChild>
            <Button variant="ghost">Đóng</Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

export function PlaceListPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [notes, setNotes] = useState<FoodNote[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [mealFilter, setMealFilter] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);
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

  // Offer only categories actually present among this destination's places.
  const usedCategories = useMemo(() => {
    const ids = new Set(notes.map((n) => n.categoryId));
    return categories.filter((c) => ids.has(c.id));
  }, [notes, categories]);

  const activeFilterCount = (categoryFilter !== 'all' ? 1 : 0) + (mealFilter !== 'all' ? 1 : 0);

  const visible = useMemo(
    () =>
      notes.filter((n) => {
        if (categoryFilter !== 'all' && n.categoryId !== categoryFilter) return false;
        if (mealFilter !== 'all' && !n.mealTimes.includes(mealFilter)) return false;
        return true;
      }),
    [notes, categoryFilter, mealFilter]
  );

  return (
    <div>
      <ScreenHeader title={destinationName} />

      <div className="mb-3 flex items-center gap-2">
        {/* Tap-to-search box → dedicated search screen (keeps destination in URL). */}
        <button
          type="button"
          onClick={() => navigate(`/destination/${id}/search`)}
          className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-muted-foreground"
          aria-label={`Tìm quán ở ${destinationName}`}
        >
          <Search className="h-4 w-4" />
          Tìm quán ở {destinationName}…
        </button>
        <Button
          size="icon"
          variant="outline"
          aria-label="Bộ lọc"
          className="relative shrink-0"
          onClick={() => setFilterOpen(true)}
        >
          <SlidersHorizontal className="h-4 w-4" />
          {activeFilterCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {activeFilterCount}
            </span>
          )}
        </Button>
      </div>

      <FilterDrawer
        open={filterOpen}
        onOpenChange={setFilterOpen}
        categories={usedCategories}
        category={categoryFilter}
        meal={mealFilter}
        onApply={(cat, meal) => {
          setCategoryFilter(cat);
          setMealFilter(meal);
        }}
      />

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <UtensilsCrossed className="h-10 w-10" />
          <p>
            {notes.length === 0
              ? `Chưa có quán nào ở ${destinationName}.`
              : 'Không có quán khớp bộ lọc.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {visible.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              categoryName={categoryName(note.categoryId)}
              locationName={destinationName}
              layout="grid"
              onOpen={(n) => navigate(`/place/${n.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
