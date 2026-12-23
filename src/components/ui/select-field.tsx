import { lazy, Suspense, useState } from 'react';
import { Select, SELECT_STYLE, SelectChevron } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface SelectOption {
  id: string;
  label: string;
  /** A few words after the label: how many places, which day. */
  hint?: string;
}

export interface SelectFieldProps {
  options: readonly SelectOption[];
  value: string;
  onChange: (id: string) => void;
  /** What is being chosen: the sheet's title, and the name when no label points here. */
  title: string;
  /** Offers "nothing chosen" (`''`) under this name. */
  emptyLabel?: string;
  /** Shown for a value the options no longer hold, instead of a blank. */
  unknownLabel?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

/** Past this many the phone's own picker is a long scroll with nothing to type in. */
const SEARCH_FROM = 9;

// Its own chunk: the home screen uses this field, and must not carry the sheet
// library in the first download.
const SelectSheet = lazy(() =>
  import('./select-sheet').then((m) => ({ default: m.SelectSheet }))
);

/**
 * A dropdown for lists that grow with the data (destinations, stops, people).
 * Few options: the phone's own picker. Many: a sheet with a search box.
 */
export function SelectField({
  options,
  value,
  onChange,
  title,
  emptyLabel,
  unknownLabel = 'Không còn trong danh sách',
  id,
  disabled = false,
  className,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  /** Kept mounted once used, so closing can animate. */
  const [used, setUsed] = useState(false);

  const all: readonly SelectOption[] =
    emptyLabel === undefined ? options : [{ id: '', label: emptyLabel }, ...options];
  const current = all.find((o) => o.id === value);
  const named = id ? {} : { 'aria-label': title };

  if (options.length < SEARCH_FROM) {
    return (
      <Select
        {...(id ? { id } : {})}
        {...named}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      >
        {all.map((o) => (
          <option key={o.id} value={o.id}>
            {o.hint ? `${o.label} (${o.hint})` : o.label}
          </option>
        ))}
        {!current && <option value={value}>{value ? unknownLabel : title}</option>}
      </Select>
    );
  }

  return (
    <span className="relative block min-w-0">
      <button
        type="button"
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        {...(id ? { id } : {})}
        {...named}
        disabled={disabled}
        onClick={() => {
          setUsed(true);
          setOpen(true);
        }}
        className={cn(SELECT_STYLE, className)}
      >
        {current?.label ?? (value ? unknownLabel : title)}
      </button>
      <SelectChevron />
      {used && (
        <Suspense fallback={null}>
          <SelectSheet
            open={open}
            onOpenChange={setOpen}
            title={title}
            options={all}
            value={value}
            onPick={(next) => {
              setOpen(false);
              onChange(next);
            }}
          />
        </Suspense>
      )}
    </span>
  );
}
