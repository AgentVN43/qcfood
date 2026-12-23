import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Chip, ChipRow, RemovableChip } from '@/components/ui/chip';
import { withGroups, type PlaceFilters } from '@/lib/placeFilter';
import { placeGroup, placeTypeName } from '@/lib/placeTypes';
import { TRAVEL_CATEGORIES, type TravelCategoryId } from '@/lib/travelCategories';
import { MEAL_TIMES, type Category, type FoodNote, type Tag } from '@/types';

interface Option<T extends string = string> {
  id: T;
  label: string;
}

export interface FilterOptions {
  groups: Option<TravelCategoryId>[];
  types: Option[];
  tags: Option[];
}

/** Offers only what these places actually use: no chip leads to an empty list. */
export function useFilterOptions(
  places: readonly FoodNote[],
  categories: Category[],
  tags: readonly Tag[]
): FilterOptions {
  return useMemo(() => {
    const groups = new Set(places.map((p) => placeGroup(p.categoryId)));
    const types = [...new Set(places.map((p) => p.categoryId).filter(Boolean))];
    const dishes = new Set(places.flatMap((p) => p.tags));
    return {
      groups: TRAVEL_CATEGORIES.filter((g) => groups.has(g.id)).map((g) => ({
        id: g.id,
        label: g.id === 'other' ? 'Chưa phân loại' : g.label,
      })),
      types: types.map((id) => ({ id, label: placeTypeName(id, categories) })),
      tags: tags.filter((t) => dishes.has(t.id)).map((t) => ({ id: t.id, label: t.name })),
    };
  }, [places, categories, tags]);
}

/** The group row. Several can be on at once; «Tất cả» is none of them. */
export function GroupChips({
  options,
  value,
  onChange,
}: {
  options: readonly Option<TravelCategoryId>[];
  value: readonly TravelCategoryId[];
  onChange: (next: TravelCategoryId[]) => void;
}) {
  if (options.length < 2) return null;
  return (
    <ChipRow aria-label="Lọc theo nhóm">
      <Chip active={value.length === 0} onClick={() => onChange([])}>
        Tất cả
      </Chip>
      {options.map(({ id, label }) => {
        const Icon = TRAVEL_CATEGORIES.find((g) => g.id === id)!.icon;
        const active = value.includes(id);
        return (
          <Chip
            key={id}
            active={active}
            onClick={() => onChange(active ? value.filter((v) => v !== id) : [...value, id])}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </Chip>
        );
      })}
    </ChipRow>
  );
}

export interface ActiveFilter {
  key: string;
  label: string;
  onRemove: () => void;
}

/** One entry per choice that is on, each knowing how to take itself off. */
export function activeFilters(
  filters: PlaceFilters,
  options: FilterOptions,
  onChange: (next: PlaceFilters) => void
): ActiveFilter[] {
  const label = (list: readonly Option[], id: string) =>
    list.find((o) => o.id === id)?.label ?? 'Bộ lọc khác';
  const without = (key: 'types' | 'tags' | 'meals', id: string) => () =>
    onChange({ ...filters, [key]: filters[key].filter((v) => v !== id) });
  return [
    ...filters.groups.map((id) => ({
      key: `group-${id}`,
      label: label(options.groups, id),
      onRemove: () =>
        onChange(
          withGroups(
            filters,
            filters.groups.filter((g) => g !== id)
          )
        ),
    })),
    ...filters.types.map((id) => ({
      key: `type-${id}`,
      label: label(options.types, id),
      onRemove: without('types', id),
    })),
    ...filters.tags.map((id) => ({
      key: `tag-${id}`,
      label: label(options.tags, id),
      onRemove: without('tags', id),
    })),
    ...filters.meals.map((id) => ({
      key: `meal-${id}`,
      label: label(MEAL_TIMES, id),
      onRemove: without('meals', id),
    })),
  ];
}

/** What is narrowing the list right now, so no filter is ever hidden. */
export function ActiveFilterChips({
  items,
  onClear,
}: {
  items: readonly ActiveFilter[];
  onClear: () => void;
}) {
  if (items.length === 0) return null;
  return (
    <ChipRow aria-label="Đang lọc">
      {items.map(({ key, label, onRemove }) => (
        <RemovableChip key={key} label={label} onRemove={onRemove} />
      ))}
      <Button variant="ghost" size="sm" className="h-9 shrink-0 text-destructive" onClick={onClear}>
        Xoá hết
      </Button>
    </ChipRow>
  );
}
