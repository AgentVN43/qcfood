import { describe, expect, it } from 'vitest';
import { validateUsername } from './profileService';

describe('validateUsername', () => {
  it('accepts lowercase letters, digits and underscores', () => {
    expect(validateUsername('an_nk99')).toBeNull();
    expect(validateUsername('abc')).toBeNull();
  });

  it('accepts a name that only needs lowercasing or trimming', () => {
    expect(validateUsername('  AnNK  ')).toBeNull();
  });

  it('rejects names that are too short or too long', () => {
    expect(validateUsername('ab')).toMatch(/3 ký tự/);
    expect(validateUsername('a'.repeat(21))).toMatch(/20 ký tự/);
  });

  it('rejects spaces and punctuation', () => {
    expect(validateUsername('an nk')).toMatch(/chữ thường/i);
    expect(validateUsername('an.nk')).toMatch(/chữ thường/i);
    expect(validateUsername('an-nk')).toMatch(/chữ thường/i);
  });
});
