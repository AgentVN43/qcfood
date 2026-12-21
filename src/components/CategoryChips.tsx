import { TRAVEL_CATEGORIES, type TravelCategoryId } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';

export interface CategoryChipsProps {
  value: TravelCategoryId;
  onChange: (category: TravelCategoryId) => void;
  /** The fieldset's legend; every add form asks the same question. */
  legend?: string;
  disabled?: boolean;
}

/**
 * The six travel groups as a row of chips. Shared so that picking a group feels
 * the same wherever something is added — a place, a receipt, a memory.
 */
export function CategoryChips({
  value,
  onChange,
  legend = 'Nhóm',
  disabled = false,
}: CategoryChipsProps) {
  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {TRAVEL_CATEGORIES.map(({ id, label, icon: Icon, text, soft }) => (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={value === id}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium disabled:opacity-50',
              value === id
                ? cn(soft, text, 'ring-1 ring-current')
                : 'bg-surface-subtle text-muted-foreground'
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
