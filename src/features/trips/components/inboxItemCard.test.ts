import { describe, expect, it } from 'vitest';
import type { TripMember, VoteValue } from '@/types';
import { tallyVotes, voteRoster } from './InboxItemCard';

function member(partial: Partial<TripMember> & Pick<TripMember, 'id'>): TripMember {
  return {
    tripId: 'trip-1',
    userId: null,
    displayName: 'Ai đó',
    role: 'editor',
    createdAt: 0,
    ...partial,
  };
}

describe('voteRoster', () => {
  const roster = [
    member({ id: 'm1', userId: 'u1', displayName: 'Tôi', role: 'owner' }),
    member({ id: 'm2', userId: 'u2', displayName: 'Lan' }),
    member({ id: 'm3', userId: 'u3', displayName: 'Minh' }),
  ];

  it('says who voted which way and who has not', () => {
    const votes: Record<string, VoteValue> = { u1: 'yes', u2: 'no' };
    expect(voteRoster(roster, votes, 'u1')).toEqual([
      { memberId: 'm1', name: 'Tôi', isMe: true, vote: 'yes' },
      { memberId: 'm2', name: 'Lan', isMe: false, vote: 'no' },
      { memberId: 'm3', name: 'Minh', isMe: false, vote: null },
    ]);
  });

  it('leaves out a member with no account — they can never vote', () => {
    const withGuest = [...roster, member({ id: 'm4', displayName: 'Khách' })];
    expect(voteRoster(withGuest, {}, null).map((v) => v.memberId)).toEqual(['m1', 'm2', 'm3']);
  });

  it('treats a junk value in the jsonb column as no vote', () => {
    const votes = { u1: 'maybe' } as unknown as Record<string, VoteValue>;
    expect(voteRoster(roster, votes, null)[0]?.vote).toBeNull();
  });

  it('marks nobody as me when signed out', () => {
    expect(voteRoster(roster, {}, null).every((v) => !v.isMe)).toBe(true);
  });
});

describe('tallyVotes', () => {
  it('counts each side and ignores anything else', () => {
    const votes = { a: 'yes', b: 'yes', c: 'no', d: 'maybe' } as unknown as Record<
      string,
      VoteValue
    >;
    expect(tallyVotes(votes)).toEqual({ yes: 2, no: 1 });
  });
});
