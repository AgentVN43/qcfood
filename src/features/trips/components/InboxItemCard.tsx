import { useState } from 'react';
import { Check, Clock, ExternalLink, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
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

/**
 * One suggestion in the Shared Inbox, as a single line: what it is, how the vote
 * stands, and the two votes. Who voted, the note and deleting it are a tap away,
 * so ten suggestions read as a list and not as ten forms.
 */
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
  const [open, setOpen] = useState(false);
  const category = travelCategory(item.travelCategory);
  const { yes, no, eligible } = tallyMemberVotes(members, item.votes);
  const myVote = myUserId ? (item.votes[myUserId] ?? null) : null;
  const voters = voteRoster(members, item.votes, myUserId);
  const outcome = voteOutcome(yes, no, eligible);
  const name = place?.placeName || item.title || category.label;
  const sourceHref = openMapsUrl(null, item.sourceUrl, null);
  const tone =
    outcome === 'agreed'
      ? 'text-success'
      : outcome === 'rejected'
        ? 'text-destructive'
        : outcome === 'tie'
          ? 'text-warning'
          : 'text-muted-foreground';

  const voteButton = (value: VoteValue, label: string, Icon: typeof ThumbsUp) => (
    <button
      type="button"
      aria-label={`${label}: ${name}`}
      aria-pressed={myVote === value}
      disabled={readOnly}
      onClick={() => onVote(myVote === value ? null : value)}
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        myVote !== value
          ? 'border-border bg-surface text-muted-foreground'
          : value === 'yes'
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-destructive bg-destructive text-destructive-foreground'
      )}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );

  return (
    <article className="rounded-xl bg-background px-2.5 py-2">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <PlaceThumb
            place={place}
            fallbackIcon={category.icon}
            fallbackClassName={cn(category.soft, category.text)}
            size="sm"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className={cn('tabular block truncate text-xs', tone)}>
              {yes} đi · {no} bỏ qua
              {item.dayNumber != null && ` · Ngày ${item.dayNumber}`}
            </span>
          </span>
        </button>
        {voteButton('yes', 'Đi', ThumbsUp)}
        {voteButton('no', 'Bỏ qua', ThumbsDown)}
      </div>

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

      {open && (
        <div className="mt-2 space-y-2 border-t border-border/70 pt-2 text-xs">
          <p className="text-muted-foreground">
            {category.label}
            {item.timeSlot && ` · ${slotLabel(item.timeSlot)}`} ·{' '}
            <span className={cn('font-medium', tone)}>{outcomeLabel(outcome)}</span>
          </p>
          {item.note && <p className="text-foreground-soft">{item.note}</p>}

          {voters.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Ai đã bỏ phiếu">
              {voters.map((voter) => (
                <li
                  key={voter.memberId}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5',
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
                    {voter.vote === 'yes'
                      ? 'đã chọn đi'
                      : voter.vote === 'no'
                        ? 'bỏ qua'
                        : 'chưa chọn'}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2">
            {sourceHref ? (
              <a
                href={sourceHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1 font-medium text-primary"
              >
                Mở link gốc
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : (
              <span />
            )}
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              aria-label={`Xoá ${name}`}
              disabled={readOnly}
              onClick={onRemove}
            >
              <Trash2 className="h-4 w-4" />
              Xoá
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}
