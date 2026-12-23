import { Check, Clock, ExternalLink, MapPin, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { travelCategory } from '@/lib/travelCategories';
import { slotLabel } from '@/lib/dayRhythms';
import { cn } from '@/lib/utils';
import { PlaceThumb } from '@/components/PlaceThumb';
import { openMapsUrl } from '../utils/directions';
import { outcomeLabel, tallyMemberVotes, voteOutcome } from '../utils/voteOutcome';
import type { FoodNote, TripMember, TripPlaceItem, VoteValue } from '@/types';

export interface InboxItemCardProps {
  item: TripPlaceItem;
  /** The saved place behind this suggestion, when there is one: its name and
   *  its photo both come from here. */
  place?: FoodNote | undefined;
  /** The signed-in user, to highlight their own vote. */
  myUserId: string | null;
  /** The roster, so the card can say who has voted and who is still missing. */
  members: TripMember[];
  /**
   * Whether this person may break a tie. Only the owner sees the per-item
   * confirm, and only on a tie: everything with a real majority is promoted by
   * the one button at the top of the inbox, not card by card.
   */
  canBreakTie: boolean;
  /** Offline: votes and removals cannot be written. */
  readOnly?: boolean;
  onVote: (vote: VoteValue | null) => void;
  onConfirm: () => void;
  onRemove: () => void;
}

export interface VoterState {
  memberId: string;
  name: string;
  isMe: boolean;
  vote: VoteValue | null;
}

/**
 * Who has voted and who has not. Only members with an account can vote, so a
 * name-only member is left out — otherwise the tally could never be complete.
 */
export function voteRoster(
  members: TripMember[],
  votes: Record<string, VoteValue>,
  myUserId: string | null
): VoterState[] {
  return members
    .filter((member) => member.userId !== null)
    .map((member) => {
      const raw = votes[member.userId as string];
      return {
        memberId: member.id,
        name: member.displayName,
        isMe: member.userId === myUserId,
        vote: raw === 'yes' || raw === 'no' ? raw : null,
      };
    });
}

/** One suggestion in the Shared Inbox: who likes it, and the two ways out. */
export function InboxItemCard({
  item,
  place,
  myUserId,
  members,
  canBreakTie,
  readOnly = false,
  onVote,
  onConfirm,
  onRemove,
}: InboxItemCardProps) {
  const category = travelCategory(item.travelCategory);
  const { yes, no, eligible } = tallyMemberVotes(members, item.votes);
  const myVote = myUserId ? (item.votes[myUserId] ?? null) : null;
  const voters = voteRoster(members, item.votes, myUserId);
  const outcome = voteOutcome(yes, no, eligible);
  const waiting = voters.filter((v) => v.vote === null);
  const name = place?.placeName || item.title || category.label;

  const sourceHref = openMapsUrl(null, item.sourceUrl, null);

  return (
    <article className="rounded-2xl border border-border/70 bg-surface p-3.5 shadow-card">
      <div className="flex items-start gap-3">
        <PlaceThumb
          place={place}
          fallbackIcon={category.icon}
          fallbackClassName={cn(category.soft, category.text)}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-semibold">{name}</h4>
          <p className="text-xs text-muted-foreground">
            {category.label}
            {item.dayNumber != null && (
              <span className="ml-1 text-primary">· Ngày {item.dayNumber}</span>
            )}
            {item.timeSlot && (
              <span className="ml-1 text-primary">· {slotLabel(item.timeSlot)}</span>
            )}
            {item.lat != null && item.lng != null && (
              <span className="ml-1 inline-flex items-center gap-0.5">
                <MapPin className="h-3 w-3" aria-hidden="true" /> có toạ độ
              </span>
            )}
          </p>
          {item.note && <p className="mt-1 text-xs text-foreground-soft">{item.note}</p>}
          {sourceHref && (
            <a
              href={sourceHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
            >
              Mở link gốc
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Xoá ${name}`}
          disabled={readOnly}
          onClick={onRemove}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5">
        <Button
          variant={myVote === 'yes' ? 'default' : 'outline'}
          size="sm"
          aria-pressed={myVote === 'yes'}
          disabled={readOnly}
          onClick={() => onVote(myVote === 'yes' ? null : 'yes')}
        >
          <ThumbsUp className="h-3.5 w-3.5" />
          Đi {yes > 0 && <span className="tabular">{yes}</span>}
        </Button>
        <Button
          variant={myVote === 'no' ? 'destructive' : 'outline'}
          size="sm"
          aria-pressed={myVote === 'no'}
          disabled={readOnly}
          onClick={() => onVote(myVote === 'no' ? null : 'no')}
        >
          <ThumbsDown className="h-3.5 w-3.5" />
          Bỏ qua {no > 0 && <span className="tabular">{no}</span>}
        </Button>

        <span className="tabular ml-auto text-xs text-muted-foreground">
          {yes + no}/{voters.length} đã chọn
        </span>
      </div>

      {voters.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Ai đã bỏ phiếu">
          {voters.map((voter) => (
            <li
              key={voter.memberId}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs',
                voter.vote === 'yes'
                  ? 'bg-success-soft text-success'
                  : voter.vote === 'no'
                    ? 'bg-destructive-soft text-destructive'
                    : 'bg-surface-subtle text-muted-foreground',
                voter.isMe && 'font-semibold'
              )}
            >
              {voter.vote === 'yes' ? (
                <ThumbsUp className="h-3 w-3" aria-hidden="true" />
              ) : voter.vote === 'no' ? (
                <ThumbsDown className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Clock className="h-3 w-3" aria-hidden="true" />
              )}
              <span className="max-w-24 truncate">{voter.name}</span>
              <span className="sr-only">
                {voter.vote === 'yes' ? 'đã chọn đi' : voter.vote === 'no' ? 'bỏ qua' : 'chưa chọn'}
              </span>
            </li>
          ))}
        </ul>
      )}

      {waiting.length > 0 && waiting.length < voters.length && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Còn chờ {waiting.map((v) => v.name).join(', ')}
        </p>
      )}

      <p
        className={cn(
          'mt-1.5 text-xs font-medium',
          outcome === 'agreed'
            ? 'text-success'
            : outcome === 'rejected'
              ? 'text-destructive'
              : outcome === 'tie'
                ? 'text-warning'
                : 'text-muted-foreground'
        )}
      >
        {outcomeLabel(outcome)}
      </p>

      {canBreakTie && outcome === 'tie' && (
        <Button
          variant="accent"
          size="sm"
          className="mt-2 w-full"
          disabled={readOnly}
          onClick={onConfirm}
        >
          <Check className="h-4 w-4" />
          Quyết: vẫn đi
        </Button>
      )}
    </article>
  );
}
