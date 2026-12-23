import { describe, expect, it } from 'vitest';
import { eligibleVoters, outcomeLabel, tallyMemberVotes, voteOutcome } from './voteOutcome';

describe('voteOutcome', () => {
  it('agrees on a real majority with an odd roster', () => {
    // 3 người, 2 muốn đi → cả nhóm đi.
    expect(voteOutcome(2, 1, 3)).toBe('agreed');
  });

  it('agrees on a real majority with an even roster', () => {
    // 4 người, 3 muốn đi → cả nhóm đi.
    expect(voteOutcome(3, 1, 4)).toBe('agreed');
  });

  it('calls an even split a tie for the owner to break', () => {
    expect(voteOutcome(2, 2, 4)).toBe('tie');
    expect(voteOutcome(1, 1, 2)).toBe('tie');
  });

  it('keeps waiting when a missing vote could still tie it', () => {
    // 4 người, 2 thuận 1 chống: lá thứ tư quyết, chưa thể chốt.
    expect(voteOutcome(2, 1, 4)).toBe('waiting');
  });

  it('rejects once no has a majority of its own', () => {
    expect(voteOutcome(1, 2, 3)).toBe('rejected');
    expect(voteOutcome(1, 3, 4)).toBe('rejected');
  });

  it('lets one member decide their own trip', () => {
    expect(voteOutcome(1, 0, 1)).toBe('agreed');
    expect(voteOutcome(0, 1, 1)).toBe('rejected');
    // Đi một mình: thêm vào tức là đã muốn đi, không phải tự bỏ phiếu cho mình.
    expect(voteOutcome(0, 0, 1)).toBe('agreed');
  });

  it('waits when nobody has voted', () => {
    expect(voteOutcome(0, 0, 4)).toBe('waiting');
  });

  it('never agrees when no one is allowed to vote', () => {
    // A tally cannot outrun an empty roster, whatever the jsonb column holds.
    expect(voteOutcome(3, 0, 0)).toBe('waiting');
  });

  it('is not fooled by more votes than members', () => {
    // Stale votes from a member who left must not pass for a majority of a
    // roster that no longer includes them.
    expect(voteOutcome(5, 0, 0)).toBe('waiting');
  });
});

describe('eligibleVoters', () => {
  it('counts only members with an account', () => {
    expect(
      eligibleVoters([{ userId: 'u1' }, { userId: null }, { userId: 'u2' }])
    ).toBe(2);
  });

  it('is zero for a roster of guests', () => {
    expect(eligibleVoters([{ userId: null }])).toBe(0);
  });
});

describe('tallyMemberVotes', () => {
  it('counts yes and no against the roster', () => {
    expect(
      tallyMemberVotes([{ userId: 'u1' }, { userId: 'u2' }, { userId: 'u3' }], {
        u1: 'yes',
        u2: 'no',
      })
    ).toEqual({ yes: 1, no: 1, eligible: 3 });
  });

  it('ignores a vote from someone who is no longer a member', () => {
    // The jsonb column keeps the vote after the person leaves; three members
    // must not inherit a majority from four.
    const tally = tallyMemberVotes([{ userId: 'u1' }, { userId: 'u2' }, { userId: 'u3' }], {
      u1: 'yes',
      u2: 'yes',
      gone: 'yes',
      'also-gone': 'yes',
    });
    expect(tally).toEqual({ yes: 2, no: 0, eligible: 3 });
    expect(voteOutcome(tally.yes, tally.no, tally.eligible)).toBe('agreed');
  });

  it('does not count a guest who cannot vote', () => {
    expect(tallyMemberVotes([{ userId: 'u1' }, { userId: null }], { u1: 'yes' })).toEqual({
      yes: 1,
      no: 0,
      eligible: 1,
    });
  });

  it('ignores a value that is neither yes nor no', () => {
    expect(tallyMemberVotes([{ userId: 'u1' }], { u1: 'maybe' })).toEqual({
      yes: 0,
      no: 0,
      eligible: 1,
    });
  });
});

describe('outcomeLabel', () => {
  it('names every outcome', () => {
    expect(outcomeLabel('agreed')).toMatch(/đồng ý/);
    expect(outcomeLabel('tie')).toMatch(/Hoà phiếu/);
    expect(outcomeLabel('rejected')).toMatch(/không chọn/);
    expect(outcomeLabel('waiting')).toMatch(/chờ/);
  });
});
