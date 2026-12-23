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
import { ToggleChips } from '@/components/PlaceFields';
import {
  asksAboutFood,
  countFilters,
  matchesFilters,
  NO_FILTERS,
  withGroups,
  type PlaceFilters,
} from '@/lib/placeFilter';
import { placeGroup, placeTypeName } from '@/lib/placeTypes';
import { TRAVEL_CATEGORIES, type TravelCategoryId } from '@/lib/travelCategories';
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import { MEAL_TIMES, type Category, type FoodNote, type LocationAlbum, type RatingSummary, type Tag } from '@/types';

interface Option<T extends string = string> {
  id: T;
  label: string;
}

interface FilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Only what this destination's places actually use. */
  groups: Option<TravelCategoryId>[];
  types: Option[];
  tags: Option[];
  filters: PlaceFilters;
  onApply: (filters: PlaceFilters) => void;
}

function FilterDrawer({
  open,
  onOpenChange,
  groups,
  types,
  tags,
  filters,
  onApply,
}: FilterDrawerProps) {
  const [draft, setDraft] = useState(filters);

  // Sync draft from applied values each time the drawer opens.
  useEffect(() => {
    if (open) setDraft(filters);
  }, [open, filters]);

  const food = asksAboutFood(draft.groups);
  const typesShown = types.filter(
    (t) => draft.groups.length === 0 || draft.groups.includes(placeGroup(t.id))
  );

  const row = (
    label: string,
    options: Option[],
    value: readonly string[],
    onChange: (next: string[]) => void
  ) =>
    options.length > 0 && (
      <div role="group" aria-label={label} className="space-y-2">
        <p className="text-sm font-medium">{label}</p>
        <ToggleChips options={options} value={value} onChange={onChange} />
      </div>
    );

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader>
          <DrawerTitle>Bộ lọc</DrawerTitle>
        </DrawerHeader>
        <div className="space-y-4 overflow-y-auto px-4">
          {row('Nhóm', groups, draft.groups, (next) =>
            setDraft((d) => withGroups(d, next as TravelCategoryId[]))
          )}
          {row('Phân loại', typesShown, draft.types, (next) =>
            setDraft((d) => ({ ...d, types: next }))
          )}
          {food && row('Món', tags, draft.tags, (next) => setDraft((d) => ({ ...d, tags: next })))}
          {food &&
            row('Bữa', [...MEAL_TIMES], draft.meals, (next) =>
              setDraft((d) => ({ ...d, meals: next }))
            )}
        </div>
        <DrawerFooter>
          <Button
            onClick={() => {
              onApply(draft);
              onOpenChange(false);
            }}
          >
            Áp dụng
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              onApply(NO_FILTERS);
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
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});
  const [filters, setFilters] = useState<PlaceFilters>(NO_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [visible, cats, dests, tags] = await Promise.all([
      places.getVisiblePlaces(),
      places.getCategories(),
      places.getLocationAlbums(),
      places.getTags(),
    ]);
    const scoped = visible
      .filter((p) => p.locationAlbumId === id)
      .sort((a, b) => b.createdAt - a.createdAt);
    setNotes(scoped);
    setCategories(cats);
    setDestinations(dests);
    setAllTags(tags);
    setLoading(false);
    setSummaries(await reviews.getRatingSummaries(scoped.map((n) => n.id)));
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const destinationName = useMemo(
    () => destinations.find((d) => d.id === id)?.name ?? 'Điểm đến',
    [destinations, id]
  );
  const categoryName = useCallback(
    (cid: string) => placeTypeName(cid, categories),
    [categories]
  );

  // Offer only what this destination's places actually use.
  const usedGroups = useMemo(() => {
    const ids = new Set(notes.map((n) => placeGroup(n.categoryId)));
    return TRAVEL_CATEGORIES.filter((g) => ids.has(g.id)).map((g) => ({
      id: g.id,
      label: g.id === 'other' ? 'Chưa phân loại' : g.label,
    }));
  }, [notes]);

  const usedTypes = useMemo(
    () =>
      [...new Set(notes.map((n) => n.categoryId).filter(Boolean))].map((typeId) => ({
        id: typeId,
        label: placeTypeName(typeId, categories),
      })),
    [notes, categories]
  );

  const usedTags = useMemo(() => {
    const ids = new Set(notes.flatMap((n) => n.tags));
    return allTags.filter((t) => ids.has(t.id)).map((t) => ({ id: t.id, label: t.name }));
  }, [notes, allTags]);

  const activeFilterCount = countFilters(filters);
  const visible = useMemo(() => notes.filter((n) => matchesFilters(n, filters)), [notes, filters]);

  return (
    <div>
      <ScreenHeader title={destinationName} />

      <div className="mb-3 flex items-center gap-2">
        {/* Tap-to-search box → dedicated search screen (keeps destination in URL). */}
        <button
          type="button"
          onClick={() => navigate(`/destination/${id}/search`)}
          className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-muted-foreground"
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
        groups={usedGroups}
        types={usedTypes}
        tags={usedTags}
        filters={filters}
        onApply={setFilters}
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
              ratingSummary={summaries[note.id]}
              onOpen={(n) => navigate(`/place/${n.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
