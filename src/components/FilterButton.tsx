import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { ToggleChips } from '@/components/PlaceFields';
import type { FilterOptions } from '@/components/PlaceFilterBar';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import {
  asksAboutFood,
  countFilters,
  NO_FILTERS,
  withGroups,
  type PlaceFilters,
} from '@/lib/placeFilter';
import { placeGroup } from '@/lib/placeTypes';
import type { TravelCategoryId } from '@/lib/travelCategories';
import { MEAL_TIMES } from '@/types';

/** «Lọc»: the button, and the sheet with every row of choices. */
export function FilterButton({
  options,
  filters,
  onApply,
}: {
  options: FilterOptions;
  filters: PlaceFilters;
  onApply: (filters: PlaceFilters) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const count = countFilters(filters);

  // Start from what is applied each time the sheet opens.
  useEffect(() => {
    if (open) setDraft(filters);
  }, [open, filters]);

  const food = asksAboutFood(draft.groups);
  const typesShown = options.types.filter(
    (t) => draft.groups.length === 0 || draft.groups.includes(placeGroup(t.id))
  );

  const row = (
    label: string,
    choices: { id: string; label: string }[],
    value: readonly string[],
    onChange: (next: string[]) => void
  ) =>
    choices.length > 0 && (
      <div role="group" aria-label={label} className="space-y-2">
        <p className="text-sm font-medium">{label}</p>
        <ToggleChips options={choices} value={value} onChange={onChange} />
      </div>
    );

  const apply = (next: PlaceFilters) => {
    onApply(next);
    setOpen(false);
  };

  return (
    <>
      <Button variant="outline" size="sm" className="shrink-0" onClick={() => setOpen(true)}>
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        Lọc{count > 0 && ` (${count})`}
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Bộ lọc</DrawerTitle>
          </DrawerHeader>
          <div className="space-y-4 overflow-y-auto px-4 pb-1">
            {row('Nhóm', options.groups, draft.groups, (next) =>
              setDraft((d) => withGroups(d, next as TravelCategoryId[]))
            )}
            {row('Phân loại', typesShown, draft.types, (next) =>
              setDraft((d) => ({ ...d, types: next }))
            )}
            {food &&
              row('Món', options.tags, draft.tags, (next) =>
                setDraft((d) => ({ ...d, tags: next }))
              )}
            {food &&
              row('Bữa', [...MEAL_TIMES], draft.meals, (next) =>
                setDraft((d) => ({ ...d, meals: next }))
              )}
          </div>
          <DrawerFooter className="flex-row">
            <Button variant="outline" onClick={() => apply(NO_FILTERS)}>
              Xoá lọc
            </Button>
            <Button className="flex-1" onClick={() => apply(draft)}>
              Áp dụng
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
