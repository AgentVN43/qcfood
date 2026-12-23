import type { TripMember } from '@/types';

/**
 * What a trip item's votes add up to.
 *
 * `agreed` is a real majority of everyone who can vote — `yes * 2 > eligible` —
 * not "more yes than no". With four members, two yes and one no is still open,
 * because the fourth vote can tie it; calling that agreed would decide the trip
 * on a vote nobody has cast yet.
 *
 * `tie` is the one case a person has to settle: everyone voted and the two
 * sides are level. The trip owner breaks it, because somebody has to, and the
 * owner is the only role the trip already has.
 */
export type VoteOutcome = 'agreed' | 'tie' | 'rejected' | 'waiting';

export function voteOutcome(yes: number, no: number, eligible: number): VoteOutcome {
  if (eligible <= 0) return 'waiting';
  // Travelling alone there is nobody to wait for: adding it was the decision.
  if (eligible === 1) return no > 0 ? 'rejected' : 'agreed';
  if (yes * 2 > eligible) return 'agreed';
  if (no * 2 > eligible) return 'rejected';
  if (yes + no >= eligible && yes === no) return 'tie';
  return 'waiting';
}

/** How many members are allowed to vote: a name-only member has no account. */
export function eligibleVoters(members: readonly { userId: string | null }[]): number {
  return members.filter((member) => member.userId !== null).length;
}

/**
 * The tally, counted against the roster rather than off the raw column.
 *
 * `votes` is jsonb keyed by user id, and nothing deletes a row's vote when its
 * voter leaves the trip. Counting the column directly let three people inherit
 * a majority from four, including someone no longer on the trip — so a vote is
 * counted only if the person who cast it is still a member who may vote.
 */
export function tallyMemberVotes(
  members: readonly { userId: string | null }[],
  votes: Record<string, string>
): { yes: number; no: number; eligible: number } {
  let yes = 0;
  let no = 0;
  let eligible = 0;
  for (const member of members) {
    if (member.userId === null) continue;
    eligible++;
    const vote = votes[member.userId];
    if (vote === 'yes') yes++;
    else if (vote === 'no') no++;
  }
  return { yes, no, eligible };
}

/**
 * Plain Vietnamese for an outcome, so the board and the card never word the
 * same state two different ways.
 */
export function outcomeLabel(outcome: VoteOutcome): string {
  switch (outcome) {
    case 'agreed':
      return 'Cả nhóm đồng ý';
    case 'tie':
      return 'Hoà phiếu — chủ chuyến quyết';
    case 'rejected':
      return 'Nhóm không chọn';
    default:
      return 'Còn chờ phiếu';
  }
}

/** Nobody else has an account on this trip, so there is nobody to vote with. */
export function isSolo(members: readonly Pick<TripMember, 'userId'>[]): boolean {
  return members.filter((member) => member.userId !== null).length <= 1;
}
