import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InitialAvatar } from '@/components/ui/initial-avatar';

export interface MemberRowProps {
  name: string;
  /** What this person is on the trip. */
  role: string;
  onRemove?: () => void;
}

export function MemberRow({ name, role, onRemove }: MemberRowProps) {
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-xl border border-border/70 bg-surface px-3 py-1.5">
      <InitialAvatar name={name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block text-xs text-muted-foreground">{role}</span>
      </span>
      {onRemove && (
        <Button size="icon" variant="ghost" aria-label={`Bỏ ${name} khỏi chuyến`} onClick={onRemove}>
          <X className="h-4 w-4 text-destructive" />
        </Button>
      )}
    </div>
  );
}
