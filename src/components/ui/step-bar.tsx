import { cn } from '@/lib/utils';

/** How far along a form split into steps is. `step` counts from 1. */
export function StepBar({
  step,
  total,
  className,
}: {
  step: number;
  total: number;
  className?: string;
}) {
  return (
    <ol className={cn('flex items-center gap-2', className)} aria-label={`Bước ${step} trên ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <li
          key={i}
          className={cn('h-1 flex-1 rounded-full', i < step ? 'bg-primary' : 'bg-surface-subtle')}
        />
      ))}
    </ol>
  );
}
