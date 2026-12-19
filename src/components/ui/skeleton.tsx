import { cn } from '@/lib/utils';

/** Shimmer block that mirrors the real layout — never a full-page spinner (D-03). */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-xl bg-surface-subtle motion-reduce:animate-none',
        className
      )}
      {...props}
    />
  );
}
