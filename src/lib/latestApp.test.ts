import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadLatestApp } from './latestApp';

const reload = vi.fn();

beforeEach(() => {
  sessionStorage.clear();
  reload.mockClear();
  vi.stubGlobal('location', { ...window.location, reload });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reloadLatestApp', () => {
  it('reloads once, then lets the caller show its error instead of looping', async () => {
    expect(await reloadLatestApp()).toBe(true);
    expect(await reloadLatestApp()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload offline: the saved copy is all there is', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await reloadLatestApp()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
