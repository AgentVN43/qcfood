import { beforeEach, describe, expect, it } from 'vitest';
import { forgetReturn, pendingReturn, rememberReturn } from './pendingReturn';

beforeEach(forgetReturn);

describe('pendingReturn', () => {
  it('goes back to an invite or a shared trip', () => {
    rememberReturn('/t/abc123');
    expect(pendingReturn()).toBe('/t/abc123');
    rememberReturn('/invite/abc123');
    expect(pendingReturn()).toBe('/invite/abc123');
  });

  it('goes nowhere else', () => {
    for (const path of ['//evil.example', 'https://evil.example', '/t/../settings', '/settings']) {
      rememberReturn(path);
      expect(pendingReturn()).toBeNull();
    }
  });
});
