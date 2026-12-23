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

describe('settings page', () => {
  // In local mode (Supabase not configured in tests) there is no staff user,
  // so the global category/province management is hidden.
  it('hides staff management for non-staff users', async () => {
    renderSettings();
    expect(await screen.findByRole('heading', { name: 'Cá nhân' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Phân loại quán/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Điểm đến/ })).not.toBeInTheDocument();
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
    await waitFor(async () => {
      expect((await db.getAllCategories()).length).toBeGreaterThan(0);
    });
  });
});
