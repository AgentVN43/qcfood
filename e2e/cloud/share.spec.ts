import { expect, test } from '@playwright/test';
import { emptyState, mockMedia, mockSupabase } from './fixtures';

/**
 * The public itinerary. No account: these tests never sign in, which is the
 * whole point of the route — a link someone forwards has to open as-is.
 */
const SHARED = {
  name: 'Đà Lạt 3 ngày 2 đêm',
  startDate: '2026-02-01',
  endDate: '2026-02-03',
  mode: 'planned',
  destinationName: 'Đà Lạt',
  destinationImage: 'https://ik.imagekit.io/e2etest/dalat.jpg',
  memberNames: ['Tôi', 'Lan'],
  stops: [
    {
      dayNumber: 1,
      timeSlot: 'morning',
      category: 'food',
      name: 'Bánh căn Nhà Chung',
      note: 'đi sớm kẻo hết',
      lat: 11.9404,
      lng: 108.4404,
      mapsUrl: null,
    },
    {
      dayNumber: 2,
      timeSlot: 'evening',
      category: 'food',
      name: 'Lẩu gà lá é',
      note: '',
      lat: null,
      lng: null,
      mapsUrl: 'https://maps.app.goo.gl/laughe',
    },
  ],
};

test.describe('Public share view', () => {
  test('opens without signing in and lists the itinerary by day', async ({ page }) => {
    const state = emptyState();
    state.rpc['get_shared_trip'] = SHARED;
    await mockSupabase(page, state);
    await mockMedia(page);

    await page.goto('/t/sharecode123456789');

    await expect(page.getByRole('heading', { name: 'Đà Lạt 3 ngày 2 đêm' })).toBeVisible();
    await expect(page.getByText('Tôi · Lan')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ngày 1' })).toBeVisible();
    await expect(page.getByText('Bánh căn Nhà Chung')).toBeVisible();
    await expect(page.getByText('đi sớm kẻo hết')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ngày 2' })).toBeVisible();
    await expect(page.getByText('Lẩu gà lá é')).toBeVisible();

    // Nothing about money is on this page.
    await expect(page.getByText(/₫/)).toHaveCount(0);
  });

  test('offers sign-in rather than cloning when nobody is signed in', async ({ page }) => {
    const state = emptyState();
    state.rpc['get_shared_trip'] = SHARED;
    await mockSupabase(page, state);
    await mockMedia(page);

    await page.goto('/t/sharecode123456789');
    await expect(page.getByRole('button', { name: 'Đăng nhập để chép chuyến' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chép chuyến này' })).toHaveCount(0);
  });

  test('says so plainly when the link has been switched off', async ({ page }) => {
    const state = emptyState();
    state.rpc['get_shared_trip'] = null;
    await mockSupabase(page, state);
    await mockMedia(page);

    await page.goto('/t/deadcode123456789');
    await expect(page.getByRole('heading', { name: 'Link không còn hiệu lực' })).toBeVisible();
  });
});
