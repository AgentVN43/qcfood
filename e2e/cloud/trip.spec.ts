import { expect, test } from '@playwright/test';
import {
  emptyState,
  mockMedia,
  mockSupabase,
  seedTrip,
  signIn,
  TRIP_ID,
  type CloudState,
} from './fixtures';

/** Signs in, answers Supabase from `state`, and opens `path`. */
async function open(page: import('@playwright/test').Page, state: CloudState, path: string) {
  await signIn(page);
  await mockSupabase(page, state);
  await mockMedia(page);
  await page.goto(path);
}

test.describe('Create Trip Wizard', () => {
  test('walks three steps and creates the trip', async ({ page }) => {
    const state = seedTrip(emptyState());
    // The wizard creates its own trip; start from a clean trips table.
    state.trips.length = 0;
    await open(page, state, '/trips/new');

    await expect(page.getByRole('heading', { name: 'Đi đâu?' })).toBeVisible();

    // Step 1: destination, dates, auto-suggested name.
    await page.getByRole('button', { name: 'Đà Lạt' }).click();
    const days = page.getByRole('button', { name: /^\d+$/ });
    await days.nth(8).click();
    await days.nth(10).click();
    await expect(page.getByLabel('Tên chuyến')).not.toHaveValue('');

    await page.getByRole('button', { name: 'Tiếp tục' }).click();

    // Step 2: mode and budget.
    await expect(page.getByRole('heading', { name: 'Chuyến này kiểu gì?' })).toBeVisible();
    await page.getByRole('button', { name: /Đi tự do/ }).click();
    await page.getByRole('button', { name: '3.000.000' }).click();
    await expect(page.getByLabel('Ngân sách dự kiến')).toHaveValue('3.000.000');

    await page.getByRole('button', { name: 'Xem lại' }).click();

    // Step 3: the review card repeats what was chosen.
    await expect(page.getByText('Đi tự do')).toBeVisible();
    await expect(page.getByText('3.000.000 ₫')).toBeVisible();
    await page.getByRole('button', { name: 'Tạo chuyến' }).click();

    await expect(page).toHaveURL(/\/trips\/new-trips-0$/);
  });

  test('will not leave step one without a destination and dates', async ({ page }) => {
    const state = seedTrip(emptyState());
    state.trips.length = 0;
    await open(page, state, '/trips/new');
    await expect(page.getByRole('button', { name: 'Tiếp tục' })).toBeDisabled();
  });
});

test.describe('Shared Inbox', () => {
  test('shows the vote tally and confirms an item into the itinerary', async ({ page }) => {
    const state = seedTrip(emptyState());
    state.trip_places.push({
      id: 'item-1',
      trip_id: TRIP_ID,
      place_id: null,
      status: 'inbox',
      travel_category: 'food',
      title: 'Bánh căn Nhà Chung',
      lat: 11.9404,
      lng: 108.4404,
      source_url: null,
      note: 'mở tới 22h',
      day_number: null,
      time_slot: null,
      sort_order: 0,
      votes: {},
      added_by: null,
      created_at: 1,
    });
    state.rpc['vote_trip_place'] = { [`${'00000000-0000-4000-8000-000000000001'}`]: 'yes' };

    await open(page, state, `/trips/${TRIP_ID}?tab=itinerary`);

    await expect(page.getByRole('heading', { name: /Hộp gom/ })).toBeVisible();
    await expect(page.getByText('Bánh căn Nhà Chung')).toBeVisible();
    await expect(page.getByText('mở tới 22h')).toBeVisible();
    // Two members on the trip, nobody has voted yet.
    await expect(page.getByText('0/2 đã chọn')).toBeVisible();

    await page.getByRole('button', { name: /^Đi/ }).click();
    await expect(page.getByRole('button', { name: 'Chốt vào lịch trình' })).toBeVisible();
  });
});

test.describe('Expenses and settlement', () => {
  test('totals the trip and says who owes whom', async ({ page }) => {
    const state = seedTrip(emptyState());
    // Tôi paid 300k for both; Lan owes half.
    state.trip_expenses.push({
      id: 'exp-1',
      trip_id: TRIP_ID,
      amount: 300_000,
      description: 'Bún bò',
      category: 'food',
      expense_date: '2026-02-01',
      paid_by_member_id: 'mem-1',
      receipt_image: null,
      created_by: null,
      created_at: 1,
      updated_at: 1,
    });
    state.trip_expense_splits.push(
      { expense_id: 'exp-1', member_id: 'mem-1', share_amount: 150_000 },
      { expense_id: 'exp-1', member_id: 'mem-2', share_amount: 150_000 }
    );

    await open(page, state, `/trips/${TRIP_ID}?tab=expenses`);

    await expect(page.getByText('300.000 ₫').first()).toBeVisible();
    await expect(page.getByText(/Còn lại 2\.700\.000 ₫/)).toBeVisible();

    const settlement = page.getByRole('heading', { name: 'Ai trả ai bao nhiêu' });
    await expect(settlement).toBeVisible();
    // Lan → Tôi, half of what was paid.
    await expect(page.getByText('Lan')).toBeVisible();
    await expect(page.getByText('150.000 ₫')).toBeVisible();
  });

  test('refuses an expense with no amount', async ({ page }) => {
    const state = seedTrip(emptyState());
    await open(page, state, `/trips/${TRIP_ID}?tab=expenses`);

    await page.getByRole('button', { name: 'Thêm khoản chi' }).first().click();
    await page.getByRole('button', { name: 'Lưu khoản chi' }).click();
    await expect(page.getByRole('alert')).toContainText('lớn hơn 0');
  });
});
