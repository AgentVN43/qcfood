import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const IMAGE_FIXTURE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public/icons/icon-192.png'
);

/** Mocks the Worker auth endpoint and the ImageKit upload API. */
async function mockImageKit(page: Page) {
  await page.route('https://auth.e2e.test/auth', (route) =>
    route.fulfill({
      json: {
        token: 'e2e-token',
        expire: Math.floor(Date.now() / 1000) + 600,
        signature: 'a'.repeat(40),
      },
    })
  );
  await page.route('https://upload.imagekit.io/**', (route) =>
    route.fulfill({
      json: {
        fileId: 'e2e-file-id',
        url: 'https://ik.imagekit.io/e2etest/food-notes/e2e.png',
        name: 'e2e.png',
        size: 1234,
        filePath: '/food-notes/e2e.png',
        fileType: 'image',
      },
    })
  );
  // Serve a pixel for ImageKit image URLs so <img> tags do not hang.
  await page.route('https://ik.imagekit.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from([0x89, 0x50, 0x4e, 0x47]) })
  );
}

async function createNote(
  page: Page,
  name: string,
  options: { visited?: boolean; withImage?: boolean } = {}
) {
  // Navigate client-side via the bottom nav so the flow also works offline.
  if (page.url() === 'about:blank') {
    await page.goto('/');
  }
  await page.getByRole('link', { name: 'Thêm quán mới', exact: true }).click();
  await page.getByLabel(/Tên quán/).fill(name);
  if (options.visited) {
    await page.getByRole('switch').check();
    await page.getByRole('button', { name: 'Có quay lại' }).click();
    await page.getByRole('button', { name: '70', exact: true }).click();
    if (options.withImage) {
      await page.getByTestId('gallery-input').setInputFiles(IMAGE_FIXTURE);
    }
  }
  await page.getByRole('button', { name: /Lưu quán/ }).click();
  await expect(page.getByTestId('note-card').filter({ hasText: name })).toBeVisible();
}

test('create -> view -> edit -> delete note', async ({ page }) => {
  await createNote(page, 'Phở E2E');

  // view
  await page.getByTestId('note-card').click();
  const detail = page.getByRole('dialog', { name: 'Phở E2E' });
  await expect(detail).toBeVisible();
  await expect(detail.getByText('Chưa đến')).toBeVisible();

  // edit
  await detail.getByRole('button', { name: 'Sửa' }).click();
  await expect(page).toHaveURL(/\/note\/.+\/edit/);
  await page.getByLabel(/Tên quán/).fill('Phở E2E sửa');
  await page.getByRole('button', { name: 'Cập nhật' }).click();
  await expect(page.getByTestId('note-card').filter({ hasText: 'Phở E2E sửa' })).toBeVisible();

  // delete
  await page.getByTestId('note-card').click();
  await page.getByRole('dialog', { name: 'Phở E2E sửa' }).getByRole('button', { name: 'Xoá' }).click();
  await page.getByRole('dialog', { name: 'Xoá quán?' }).getByRole('button', { name: 'Xoá', exact: true }).click();
  await expect(page.getByText(/Chưa có quán nào/)).toBeVisible();
});

test('offline create -> online retry uploads the pending image', async ({ page, context }) => {
  await mockImageKit(page);
  await page.goto('/');
  await expect(page.getByText(/Chưa có quán nào/)).toBeVisible();

  await context.setOffline(true);
  await createNote(page, 'Quán Offline', { visited: true, withImage: true });
  await expect(page.getByTestId('note-pending-indicator')).toBeVisible();

  await context.setOffline(false);
  await page.getByTestId('note-card').click();
  const detail = page.getByRole('dialog', { name: 'Quán Offline' });
  await expect(detail.getByText('Chờ upload')).toBeVisible();
  await detail.getByRole('button', { name: /Thử lại/ }).click();
  await expect(detail.getByText('Đã upload')).toBeVisible();
});

test('web share target fills /add by precedence and cleans the URL', async ({ page }) => {
  const shared = 'https://www.google.com/maps/place/B%C3%BAn+B%C3%B2+E2E/@10.77,106.69,17z';
  await page.goto(`/add?title=Tiêu+đề&url=${encodeURIComponent(shared)}`);

  await expect(page.getByLabel(/Tên quán/)).toHaveValue('Bún Bò E2E');
  await expect(page.getByLabel(/Link Google Maps/)).toHaveValue(shared);
  await expect(page).toHaveURL(/\/add$/);
});

test('stays usable with 120 notes (scroll + search)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/Chưa có quán nào/)).toBeVisible();

  await page.evaluate(async () => {
    const open = indexedDB.open('food-notebook-db', 2);
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const tx = db.transaction('notes', 'readwrite');
    const store = tx.objectStore('notes');
    const now = Date.now();
    for (let i = 0; i < 120; i++) {
      store.put({
        id: `seed-${i}`,
        mapsUrl: null,
        placeName: i === 7 ? 'Quán Kim Cương' : `Quán số ${i}`,
        categoryId: 'cat-quan-coc',
        locationAlbumId: 'loc-chua-phan-loai',
        status: 'not_visited',
        personalNote: '',
        revisitScore: null,
        images: [],
        createdAt: now - i,
        updatedAt: now - i,
      });
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  });

  await page.reload();
  await expect(page.getByTestId('note-card')).toHaveCount(120);

  await page.getByLabel('Tìm theo tên quán').fill('kim cương');
  await expect(page.getByTestId('note-card')).toHaveCount(1);
  await expect(page.getByText('Quán Kim Cương')).toBeVisible();
});

test('settings: add, delete and block-delete categories', async ({ page }) => {
  // The created note uses the default category "Quán cóc".
  await createNote(page, 'Quán giữ phân loại');

  await page.goto('/settings');

  // add
  await page.getByLabel('Tên phân loại mới').fill('Ăn vặt E2E');
  await page.getByRole('button', { name: 'Thêm phân loại quán' }).click();
  await expect(page.getByRole('button', { name: 'Xoá Ăn vặt E2E' })).toBeVisible();

  // delete unused
  await page.getByRole('button', { name: 'Xoá Buffet' }).click();
  await page.getByRole('dialog', { name: 'Xoá "Buffet"?' }).getByRole('button', { name: 'Xoá', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Xoá Buffet' })).toHaveCount(0);

  // block delete in use
  await page.getByRole('button', { name: 'Xoá Quán cóc' }).click();
  await page.getByRole('dialog', { name: 'Xoá "Quán cóc"?' }).getByRole('button', { name: 'Xoá', exact: true }).click();
  await expect(page.getByText(/Không thể xoá: vẫn còn quán dùng phân loại/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xoá Quán cóc' })).toBeVisible();
});
