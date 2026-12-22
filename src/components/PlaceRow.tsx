import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { PlaceThumb } from '@/components/PlaceThumb';
import { cn } from '@/lib/utils';
import type { FoodNote } from '@/types';

export interface PlaceRowProps {
  /** The saved place behind this row, when there is one. */
  place?: FoodNote | undefined;
  /** What to call it. Falls back here when no place is saved. */
  title: string;
  subtitle?: ReactNode;
  /** Icon for a place with no photo — pass the travel group's. */
  fallbackIcon?: LucideIcon;
  fallbackClassName?: string;
  /** Score badge, distance, selects — whatever belongs at the end. */
  trailing?: ReactNode;
  /** Makes the row a button. Leave out for a row that only shows. */
  onClick?: () => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * One place, one line: photo, name, a line of detail, and whatever the screen
 * needs at the end.
 *
 * Every list of places goes through here — the picker, the shared inbox, the
 * itinerary, the nearby-duplicate prompt. Before this, each of those drew its
 * own row and only the ones on the discovery side had photos, so the same place
 * looked like two different things depending on which half of the app you were in.
 */
export function PlaceRow({
  place,
  title,
  subtitle,
  fallbackIcon,
  fallbackClassName,
  trailing,
  onClick,
  disabled = false,
  size = 'md',
  className,
}: PlaceRowProps) {
  const inner = (
    <>
      <PlaceThumb
        place={place}
        size={size === 'sm' ? 'sm' : 'md'}
        {...(fallbackIcon ? { fallbackIcon } : {})}
        {...(fallbackClassName ? { fallbackClassName } : {})}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        {subtitle && (
          <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
        )}
      </span>
      {trailing}
    </>
  );

  if (!onClick) {
    return <div className={cn('flex items-center gap-2.5', className)}>{inner}</div>;
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left',
        disabled
          ? 'border-border/60 bg-surface-subtle opacity-60'
          : 'border-border/70 bg-surface active:bg-primary-soft',
        className
      )}
    >
      {inner}
    </button>
  );
}
