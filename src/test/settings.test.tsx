import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import * as db from '@/db/database';
import { makeNote, resetDb } from './helpers';

vi.mock('@/services/imageUpload', () => ({
  uploadImage: vi.fn(),
  getThumbnailUrl: (url: string) => url,
  getFullUrl: (url: string) => url,
}));

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <App />
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await resetDb();
});

describe('settings categories/locations', () => {
  it('adds a new category', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.type(await screen.findByLabelText('Tên phân loại mới'), 'Ăn vặt');
    await user.click(screen.getByRole('button', { name: 'Thêm phân loại quán' }));

    expect(await screen.findByText('Ăn vặt')).toBeInTheDocument();
    expect((await db.getAllCategories()).some((c) => c.name === 'Ăn vặt')).toBe(true);
  });

  it('deletes an unused category after confirmation', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Xoá Buffet' }));
    const confirm = await screen.findByRole('dialog', { name: 'Xoá "Buffet"?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá' }));

    await waitFor(async () => {
      expect((await db.getAllCategories()).some((c) => c.name === 'Buffet')).toBe(false);
    });
  });

  it('blocks deleting a category referenced by a note', async () => {
    await db.saveNote(makeNote({ categoryId: 'cat-buffet' }));
    const user = userEvent.setup();
    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Xoá Buffet' }));
    const confirm = await screen.findByRole('dialog', { name: 'Xoá "Buffet"?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá' }));

    expect(await screen.findByText(/Không thể xoá: vẫn còn quán dùng phân loại/)).toBeInTheDocument();
    expect((await db.getAllCategories()).some((c) => c.name === 'Buffet')).toBe(true);
  });

  it('blocks deleting a location referenced by a note', async () => {
    await db.saveNote(makeNote({ locationAlbumId: 'loc-tphcm' }));
    const user = userEvent.setup();
    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Xoá TP.HCM' }));
    const confirm = await screen.findByRole('dialog', { name: 'Xoá "TP.HCM"?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá' }));

    expect(await screen.findByText(/Không thể xoá: vẫn còn quán dùng khu vực/)).toBeInTheDocument();
  });

  it('clears all local data after confirmation', async () => {
    await db.saveNote(makeNote());
    const user = userEvent.setup();
    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Xoá toàn bộ dữ liệu trên máy' }));
    const confirm = await screen.findByRole('dialog', { name: 'Xoá toàn bộ dữ liệu?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá tất cả' }));

    await waitFor(async () => {
      expect(await db.getAllNotes()).toHaveLength(0);
    });
    // Defaults are re-seeded so the app stays usable.
    expect((await db.getAllCategories()).length).toBeGreaterThan(0);
  });
});
