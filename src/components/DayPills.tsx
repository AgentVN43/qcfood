import { cn } from '@/lib/utils';

export interface DayPill {
  /** 0 is the pile outside any day. */
  day: number;
  label: string;
  /** A second line: the date. */
  sub?: string;
  count?: number;
}

/** The row of days over a list of what happens on one of them. */
export function DayPills({
  items,
  value,
  onChange,
  label = 'Ngày trong chuyến',
}: {
  items: readonly DayPill[];
  value: number;
  onChange: (day: number) => void;
  label?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-2 overflow-x-auto pb-1">
      {items.map(({ day, label: text, sub, count }) => (
        <button
          key={day}
          type="button"
          role="tab"
          aria-selected={value === day}
          onClick={() => onChange(day)}
          className={cn(
            'shrink-0 rounded-xl border px-3.5 py-2 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            value === day
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-surface text-muted-foreground'
          )}
        >
          {text}
          {count !== undefined && <span className="tabular"> ({count})</span>}
          {sub && <span className="tabular block font-normal">{sub}</span>}
        </button>
      ))}
    </div>
  );
}
