import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const BASE =
  'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-medium transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1';

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active: boolean;
}

/** The one filter/choice pill in the app: on or off. */
export function Chip({ active, className, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        BASE,
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-surface text-muted-foreground',
        className
      )}
      {...props}
    />
  );
}

/** A filter that is on, shown so it can be taken off with one tap. */
export function RemovableChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Bỏ lọc ${label}`}
      onClick={onRemove}
      className={cn(BASE, 'border-primary/30 bg-primary-soft text-primary')}
    >
      {label}
      <X className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

/** One line of chips that scrolls sideways, flush with the screen's edges. */
export function ChipRow({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="group"
      className={cn(
        '-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className
      )}
      {...props}
    />
  );
}

interface ChoiceProps {
  options: readonly { id: string; label: string }[];
  disabled?: boolean;
}

/** Past this many, the rest waits behind «Xem thêm»: lists grow with the data. */
const FOLD_AT = 12;

function ChoiceChips({
  options,
  isOn,
  onTap,
  disabled = false,
}: ChoiceProps & { isOn: (id: string) => boolean; onTap: (id: string) => void }) {
  const [all, setAll] = React.useState(false);
  // One or two left over are not worth a tap to see, and what is chosen always shows.
  const folded = !all && options.length > FOLD_AT + 2;
  const shown = folded ? options.filter((o, i) => i < FOLD_AT || isOn(o.id)) : options;
  return (
    <div className="flex flex-wrap gap-2">
      {shown.map(({ id, label }) => (
        <Chip key={id} active={isOn(id)} disabled={disabled} onClick={() => onTap(id)}>
          {label}
        </Chip>
      ))}
      {folded && shown.length < options.length && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className={cn(BASE, 'border-transparent text-primary')}
        >
          Xem thêm {options.length - shown.length}
        </button>
      )}
    </div>
  );
}

/** Any number of choices, wrapping over lines. */
export function ToggleChips({
  value,
  onChange,
  ...rest
}: ChoiceProps & { value: readonly string[]; onChange: (next: string[]) => void }) {
  return (
    <ChoiceChips
      {...rest}
      isOn={(id) => value.includes(id)}
      onTap={(id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])}
    />
  );
}

/** Exactly one choice: tapping another moves it, tapping the same one keeps it. */
export function SingleChips({
  value,
  onChange,
  ...rest
}: ChoiceProps & { value: string; onChange: (next: string) => void }) {
  return <ChoiceChips {...rest} isOn={(id) => id === value} onTap={onChange} />;
}
