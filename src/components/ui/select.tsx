import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Shared by the native dropdown and the searchable one, so they look alike. */
export const SELECT_STYLE =
  'h-11 w-full min-w-0 truncate rounded-xl border border-border-strong bg-surface pl-3 pr-9 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50';

export function SelectChevron() {
  return (
    <ChevronDown
      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      aria-hidden="true"
    />
  );
}

/**
 * The phone's own picker, styled like `Input`. For short, fixed lists only: a
 * list that grows with the data belongs in `SelectField`, which can be searched.
 */
const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <span className="relative block min-w-0">
      <select ref={ref} className={cn(SELECT_STYLE, 'appearance-none', className)} {...props} />
      <SelectChevron />
    </span>
  )
);
Select.displayName = 'Select';

export { Select };
