import { cn } from '@/lib/utils';

/** A person as the first letter of their name. */
export function InitialAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground',
        className
      )}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
