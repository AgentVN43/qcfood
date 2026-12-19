import { Check, ExternalLink, MapPin, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { travelCategory } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';
import type { TripPlaceItem, VoteValue } from '@/types';

export interface InboxItemCardProps {
  item: TripPlaceItem;
  /** Name to show when the item points at a saved place. */
  placeName?: string;
  /** The signed-in user, to highlight their own vote. */
  myUserId: string | null;
  memberCount: number;
  canConfirm: boolean;
  onVote: (vote: VoteValue | null) => void;
  onConfirm: () => void;
  onRemove: () => void;
}

/** Counts a vote tally without trusting unknown values in the jsonb column. */
export function tallyVotes(votes: Record<string, VoteValue>): { yes: number; no: number } {
  let yes = 0;
  let no = 0;
  for (const vote of Object.values(votes)) {
    if (vote === 'yes') yes++;
    else if (vote === 'no') no++;
  }
  return { yes, no };
}

/** One suggestion in the Shared Inbox: who likes it, and the two ways out. */
export function InboxItemCard({
  item,
  placeName,
  myUserId,
  memberCount,
  canConfirm,
  onVote,
  onConfirm,
  onRemove,
}: InboxItemCardProps) {
  const category = travelCategory(item.travelCategory);
  const { yes, no } = tallyVotes(item.votes);
  const myVote = myUserId ? (item.votes[myUserId] ?? null) : null;
  const name = placeName || item.title || category.label;

  return (
    <article className="rounded-2xl border border-border/70 bg-surface p-3.5 shadow-card">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
            category.soft,
            category.text
          )}
        >
          <category.icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-semibold">{name}</h4>
          <p className="text-xs text-muted-foreground">
            {category.label}
            {item.lat != null && item.lng != null && (
              <span className="ml-1 inline-flex items-center gap-0.5">
                <MapPin className="h-3 w-3" aria-hidden="true" /> có toạ độ
              </span>
            )}
          </p>
          {item.note && <p className="mt-1 text-xs text-foreground-soft">{item.note}</p>}
          {item.sourceUrl && (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
            >
              Mở link gốc
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
        <Button variant="ghost" size="icon" aria-label={`Xoá ${name}`} onClick={onRemove}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        <Button
          variant={myVote === 'yes' ? 'default' : 'outline'}
          size="sm"
          aria-pressed={myVote === 'yes'}
          onClick={() => onVote(myVote === 'yes' ? null : 'yes')}
        >
          <ThumbsUp className="h-3.5 w-3.5" />
          Đi {yes > 0 && <span className="tabular">{yes}</span>}
        </Button>
        <Button
          variant={myVote === 'no' ? 'destructive' : 'outline'}
          size="sm"
          aria-pressed={myVote === 'no'}
          onClick={() => onVote(myVote === 'no' ? null : 'no')}
        >
          <ThumbsDown className="h-3.5 w-3.5" />
          Bỏ qua {no > 0 && <span className="tabular">{no}</span>}
        </Button>

        <span className="tabular ml-auto text-xs text-muted-foreground">
          {yes + no}/{memberCount} đã chọn
        </span>
      </div>

      {canConfirm && (
        <Button variant="accent" size="sm" className="mt-2 w-full" onClick={onConfirm}>
          <Check className="h-4 w-4" />
          Chốt vào lịch trình
        </Button>
      )}
    </article>
  );
}
