import { useMemo, useState } from 'react';
import {
  addMonths,
  differenceInCalendarDays,
  endOfMonth,
  format,
  isAfter,
  isBefore,
  isSameDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Local calendar date as 'YYYY-MM-DD' — the shape trips store. */
export type IsoDate = string;

export interface DateRange {
  start: IsoDate | null;
  end: IsoDate | null;
}

const toIso = (date: Date): IsoDate => format(date, 'yyyy-MM-dd');
const fromIso = (iso: IsoDate): Date => new Date(`${iso}T00:00:00`);

/**
 * "3 ngày 2 đêm" for a trip. Same day in and out is one day, no night.
 * Exported on its own so the wording stays testable without rendering a calendar.
 */
export function formatTripLength(start: IsoDate | null, end: IsoDate | null): string {
  if (!start || !end) return '';
  const days = differenceInCalendarDays(fromIso(end), fromIso(start)) + 1;
  if (days < 1) return '';
  if (days === 1) return '1 ngày';
  return `${days} ngày ${days - 1} đêm`;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  className?: string;
}

/**
 * One calendar for both ends of a trip: first tap sets the departure, second the
 * return; tapping again starts over. Days before the departure can't close the
 * range, so an invalid order is simply not reachable.
 */
export function DateRangePicker({ value, onChange, className }: DateRangePickerProps) {
  const [month, setMonth] = useState<Date>(() =>
    startOfMonth(value.start ? fromIso(value.start) : new Date())
  );

  const days = useMemo(() => {
    const first = startOfMonth(month);
    const last = endOfMonth(month);
    // Mondays first, matching the Vietnamese week.
    const gridStart = startOfWeek(first, { weekStartsOn: 1 });
    const cells: (Date | null)[] = [];
    for (let d = gridStart; d < first; d = new Date(d.getTime() + 86400000)) cells.push(null);
    for (let d = 1; d <= last.getDate(); d++) {
      cells.push(new Date(month.getFullYear(), month.getMonth(), d));
    }
    return cells;
  }, [month]);

  const start = value.start ? fromIso(value.start) : null;
  const end = value.end ? fromIso(value.end) : null;

  const pick = (day: Date) => {
    // No start yet, or the range is already closed → start a new one.
    if (!start || end) return onChange({ start: toIso(day), end: null });
    if (isBefore(day, start)) return onChange({ start: toIso(day), end: null });
    onChange({ start: value.start, end: toIso(day) });
  };

  const length = formatTripLength(value.start, value.end);

  return (
    <div className={cn('rounded-2xl border border-border/70 bg-surface p-3.5', className)}>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonth(addMonths(month, -1))}
          aria-label="Tháng trước"
          className="flex h-9 w-9 items-center justify-center rounded-full text-foreground-soft hover:bg-surface-subtle"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="text-sm font-semibold tracking-tight">
          Tháng {month.getMonth() + 1} / {month.getFullYear()}
        </p>
        <button
          type="button"
          onClick={() => setMonth(addMonths(month, 1))}
          aria-label="Tháng sau"
          className="flex h-9 w-9 items-center justify-center rounded-full text-foreground-soft hover:bg-surface-subtle"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1 text-[11px] font-medium text-muted-foreground">
            {w}
          </div>
        ))}
        {days.map((day, i) => {
          if (!day) return <div key={`pad-${i}`} />;
          const isStart = start !== null && isSameDay(day, start);
          const isEnd = end !== null && isSameDay(day, end);
          const inRange =
            start !== null && end !== null && isAfter(day, start) && isBefore(day, end);
          return (
            <div
              key={toIso(day)}
              className={cn('py-0.5', inRange && 'bg-primary-soft', isStart && end && 'rounded-l-full bg-primary-soft', isEnd && 'rounded-r-full bg-primary-soft')}
            >
              <button
                type="button"
                onClick={() => pick(day)}
                aria-pressed={isStart || isEnd}
                aria-label={format(day, 'dd/MM/yyyy')}
                className={cn(
                  'tabular mx-auto flex h-10 w-10 items-center justify-center rounded-full text-sm transition-colors',
                  isStart || isEnd
                    ? 'bg-primary font-semibold text-primary-foreground'
                    : 'text-foreground hover:bg-surface-subtle'
                )}
              >
                {day.getDate()}
              </button>
            </div>
          );
        })}
      </div>

      <p className="mt-2.5 text-center text-sm text-muted-foreground" aria-live="polite">
        {length
          ? `${format(fromIso(value.start!), 'dd/MM')} – ${format(fromIso(value.end!), 'dd/MM')} · ${length}`
          : value.start
            ? 'Chọn ngày về'
            : 'Chọn ngày đi'}
      </p>
    </div>
  );
}
