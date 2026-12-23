import { NavLink, useSearchParams } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Segmented tabs for a screen whose sections live in the URL (`?tab=`), e.g. the
 * Trip Hub. They are *navigation*, not an ARIA tablist: each item is a link and the
 * active one carries `aria-current`, which is why hand-writing them is fine here —
 * there is no roving-focus widget to get wrong.
 *
 * Sticky under the hero, horizontally scrollable when the labels don't fit.
 */
export interface TabItem {
  /** Value written to the query param. */
  value: string;
  label: string;
  icon?: LucideIcon;
  /** Optional count shown after the label. */
  count?: number;
}

export interface TabsProps {
  items: TabItem[];
  /** Query parameter that holds the active tab. */
  param?: string;
  /** What the group of tabs is, for a screen reader. */
  label?: string;
  className?: string;
}

export function Tabs({ items, param = 'tab', label = 'Mục của chuyến đi', className }: TabsProps) {
  const [searchParams] = useSearchParams();
  const active = searchParams.get(param) ?? items[0]?.value;

  return (
    <nav
      aria-label={label}
      className={cn(
        'sticky top-0 z-30 -mx-4 overflow-x-auto border-b border-border/70 bg-surface/90 px-4 backdrop-blur-lg',
        className
      )}
    >
      <ul className="flex min-w-full gap-1">
        {items.map((item) => {
          const isActive = item.value === active;
          return (
            <li key={item.value} className={cn(item.icon && 'flex-1')}>
              <NavLink
                to={`?${param}=${item.value}`}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex h-11 items-center justify-center gap-1.5 whitespace-nowrap px-2 text-sm font-medium transition-colors',
                  'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors',
                  isActive
                    ? 'text-primary after:bg-primary'
                    : 'text-muted-foreground after:bg-transparent hover:text-foreground'
                )}
              >
                {item.icon && <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                {item.label}
                {item.count !== undefined && (
                  <span className="tabular text-xs text-muted-foreground">{item.count}</span>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
