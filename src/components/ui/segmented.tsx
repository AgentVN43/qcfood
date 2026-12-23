import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SegmentedProps<T extends string> {
  options: readonly { id: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (next: T) => void;
  /** What is being switched, for a screen reader. */
  label: string;
}

/**
 * A boxed switch between views of one form. For sections that live in the URL
 * use `Tabs variant="segmented"`, which looks the same but is made of links.
 */
export function Segmented<T extends string>({ options, value, onChange, label }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-surface-subtle p-1">
      {options.map(({ id, label: text, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            'flex h-10 flex-1 items-center justify-center gap-1 rounded-lg px-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            Icon ? 'text-xs' : 'text-sm',
            value === id ? 'bg-surface text-primary shadow-card' : 'text-muted-foreground'
          )}
        >
          {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
          {text}
        </button>
      ))}
    </div>
  );
}
