import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCopies } from '@/db/readCache';
import { copyStatus, savedCopy, withOfflineCopy } from './offlineCopy';

const offline = (value: boolean) =>
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(!value);
const dead = () => Promise.reject(new Error('TypeError: Failed to fetch'));
const saved = (user: string) =>
  vi.waitFor(async () => expect(await savedCopy(user, 'trips')).toEqual(['Đà Lạt']));

beforeEach(async () => {
  await clearCopies();
  await withOfflineCopy('an', 'trips', async () => ['Đà Lạt']);
  await saved('an');
});
afterEach(() => vi.restoreAllMocks());

describe('withOfflineCopy', () => {
  it('reads the copy without asking the server when offline', async () => {
    offline(true);
    const load = vi.fn(dead);
    expect(await withOfflineCopy('an', 'trips', load)).toEqual(['Đà Lạt']);
    expect(load).not.toHaveBeenCalled();
  });

  it('falls back when the server cannot be reached, and says so until it can', async () => {
    expect(await withOfflineCopy('an', 'trips', dead)).toEqual(['Đà Lạt']);
    expect(copyStatus.get()).toBe(true);
    await withOfflineCopy('an', 'trips', async () => ['Huế']);
    expect(copyStatus.get()).toBe(false);
  });

  it('never hides an answer the server did give', async () => {
    await expect(
      withOfflineCopy('an', 'trips', () => Promise.reject(new Error('permission denied')))
    ).rejects.toThrow('permission denied');
  });

  it('never shows one account the copy of another', async () => {
    offline(true);
    await expect(withOfflineCopy('binh', 'trips', dead)).rejects.toThrow();
  });
});
