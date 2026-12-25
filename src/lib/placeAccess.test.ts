import { describe, expect, it } from 'vitest';
import type { FoodNote } from '@/types';
import { inDirectory, placeAccess } from './placeAccess';

const place = (isPublic: boolean) => ({ ownerId: 'first', isPublic }) as FoodNote;
const as = (userId: string, role: string | null) => ({ configured: true, userId, role });

describe('placeAccess', () => {
  it('lets the person who added it and an admin edit a public place', () => {
    expect(placeAccess(place(true), as('first', 'user'))).toEqual({ isMine: true, canEdit: true });
    expect(placeAccess(place(true), as('boss', 'admin'))).toEqual({ isMine: false, canEdit: true });
  });

  it('refuses everyone else, mods included, and private places', () => {
    expect(placeAccess(place(true), as('x', 'user')).canEdit).toBe(false);
    expect(placeAccess(place(true), as('x', 'mod')).canEdit).toBe(false);
    expect(placeAccess(place(true), as('x', null)).canEdit).toBe(false);
    expect(placeAccess(place(false), as('boss', 'admin')).canEdit).toBe(false);
  });
});

it('keeps a private place out of the directory for everyone but its adder', () => {
  expect(inDirectory(place(true), 'x')).toBe(true);
  expect(inDirectory(place(false), 'first')).toBe(true);
  expect(inDirectory(place(false), 'x')).toBe(false);
});
