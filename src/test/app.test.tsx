import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import * as db from '@/db/database';
import * as imageSync from '@/services/imageSync';
import { uploadImage } from '@/services/imageUpload';
import { makeImageFile, makeNote, resetDb } from './helpers';
import type { UploadedImage } from '@/types';

vi.mock('@/services/imageUpload', () => ({
  uploadImage: vi.fn(),
  getThumbnailUrl: (url: string) => url,
  getFullUrl: (url: string) => url,
}));

const uploadMock = vi.mocked(uploadImage);

function uploadedResult(): UploadedImage {
  return {
    fileId: 'file-1',
    url: 'https://ik.imagekit.io/test/a.jpg',
    thumbnailUrl: 'https://ik.imagekit.io/test/a.jpg',
    name: 'a.jpg',
    size: 100,
    uploadedAt: Date.now(),
  };
}

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value });
  window.dispatchEvent(new Event(value ? 'online' : 'offline'));
}

function renderApp(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <App />
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await resetDb();
  uploadMock.mockReset();
  setOnline(true);
});

describe('add note flows', () => {
  it('adds an unvisited note with defaults and no images', async () => {
    const user = userEvent.setup();
    renderApp('/add');

    await user.type(await screen.findByLabelText(/Tên quán/), 'Phở Thìn');
    await user.click(screen.getByRole('button', { name: /Lưu quán/ }));

    await screen.findByText('Phở Thìn');
    const notes = await db.getAllNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      placeName: 'Phở Thìn',
      mapsUrl: null,
      status: 'not_visited',
      personalNote: '',
      revisitScore: null,
      images: [],
      categoryId: 'cat-quan-coc',
    });
  });

  it('requires a revisit score for visited notes', async () => {
    const user = userEvent.setup();
    renderApp('/add');

    await user.type(await screen.findByLabelText(/Tên quán/), 'Quán A');
    await user.click(screen.getByRole('switch', { name: 'Đã đến' }));
    await user.click(screen.getByRole('button', { name: /Lưu quán/ }));

    expect(await screen.findByText(/chọn điểm quay lại/i)).toBeInTheDocument();
    expect(await db.getAllNotes()).toHaveLength(0);
  });

  it('adds a visited note online and uploads images', async () => {
    uploadMock.mockResolvedValue(uploadedResult());
    const user = userEvent.setup();
    renderApp('/add');

    await user.type(await screen.findByLabelText(/Tên quán/), 'Bún Bò Huế');
    await user.click(screen.getByRole('switch', { name: 'Đã đến' }));
    await user.click(screen.getByRole('button', { name: 'Không quay lại (0)' }));
    await user.upload(screen.getByTestId('gallery-input'), makeImageFile());
    await user.click(screen.getByRole('button', { name: /Lưu quán/ }));

    await screen.findByText('Bún Bò Huế');
    const notes = await db.getAllNotes();
    expect(notes[0]?.status).toBe('visited');
    expect(notes[0]?.revisitScore).toBe(0);
    expect(notes[0]?.images).toHaveLength(1);
    expect(notes[0]?.images[0]?.syncStatus).toBe('uploaded');
    expect(await db.getLocalImagesByNoteId(notes[0]!.id)).toHaveLength(0);
  });

  it('adds a visited note offline with local_pending images', async () => {
    setOnline(false);
    const user = userEvent.setup();
    renderApp('/add');

    await user.type(await screen.findByLabelText(/Tên quán/), 'Cơm Tấm Đêm');
    await user.click(screen.getByRole('switch', { name: 'Đã đến' }));
    await user.click(screen.getByRole('button', { name: 'Có quay lại' }));
    await user.click(screen.getByRole('button', { name: '70' }));
    await user.upload(screen.getByTestId('gallery-input'), makeImageFile());
    await user.click(screen.getByRole('button', { name: /Lưu quán/ }));

    await screen.findByText('Cơm Tấm Đêm');
    const notes = await db.getAllNotes();
    expect(notes[0]?.images[0]?.syncStatus).toBe('local_pending');
    expect(await db.getLocalImagesByNoteId(notes[0]!.id)).toHaveLength(1);
    expect(uploadMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('note-pending-indicator')).toBeInTheDocument();
  });
});

describe('retry flow', () => {
  it('retries a pending image from the detail dialog after going online', async () => {
    setOnline(false);
    const user = userEvent.setup();
    renderApp('/add');

    await user.type(await screen.findByLabelText(/Tên quán/), 'Quán Retry');
    await user.click(screen.getByRole('switch', { name: 'Đã đến' }));
    await user.click(screen.getByRole('button', { name: 'Có quay lại' }));
    await user.upload(screen.getByTestId('gallery-input'), makeImageFile());
    await user.click(screen.getByRole('button', { name: /Lưu quán/ }));
    await screen.findByText('Quán Retry');

    setOnline(true);
    uploadMock.mockResolvedValue(uploadedResult());

    await user.click(screen.getByTestId('note-card'));
    await user.click(await screen.findByRole('button', { name: /Thử lại/ }));

    await waitFor(async () => {
      const notes = await db.getAllNotes();
      expect(notes[0]?.images[0]?.syncStatus).toBe('uploaded');
    });
    expect(await db.getLocalImagesByNoteId((await db.getAllNotes())[0]!.id)).toHaveLength(0);
  });
});

describe('edit flow', () => {
  it('edits a note and preserves uploaded images', async () => {
    const note = makeNote({ status: 'visited', revisitScore: 70, placeName: 'Tên cũ' });
    await db.saveNote(note);
    uploadMock.mockResolvedValue(uploadedResult());
    await imageSync.addImagesToNote(note.id, [makeImageFile()], true);

    const user = userEvent.setup();
    renderApp(`/note/${note.id}/edit`);

    const nameInput = await screen.findByLabelText(/Tên quán/);
    await user.clear(nameInput);
    await user.type(nameInput, 'Tên mới');
    await user.click(screen.getByRole('button', { name: /Cập nhật/ }));

    await screen.findByText('Tên mới');
    const updated = await db.getNote(note.id);
    expect(updated?.placeName).toBe('Tên mới');
    expect(updated?.images).toHaveLength(1);
    expect(updated?.images[0]?.syncStatus).toBe('uploaded');
  });

  it('clears images and fields when switching back to not visited', async () => {
    const note = makeNote({
      status: 'visited',
      revisitScore: 70,
      placeName: 'Quán đổi ý',
      personalNote: 'ngon',
    });
    await db.saveNote(note);
    await imageSync.addImagesToNote(note.id, [makeImageFile()], false);

    const user = userEvent.setup();
    renderApp(`/note/${note.id}/edit`);

    await screen.findByLabelText(/Tên quán/);
    await user.click(screen.getByRole('switch', { name: 'Đã đến' }));
    await user.click(screen.getByRole('button', { name: /Cập nhật/ }));

    await screen.findByText('Quán đổi ý');
    const updated = await db.getNote(note.id);
    expect(updated?.status).toBe('not_visited');
    expect(updated?.personalNote).toBe('');
    expect(updated?.revisitScore).toBeNull();
    expect(updated?.images).toHaveLength(0);
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(0);
  });
});

describe('delete flow', () => {
  it('deletes a note and its local pending blobs after confirmation', async () => {
    const note = makeNote({ status: 'visited', revisitScore: 50, placeName: 'Quán xoá' });
    await db.saveNote(note);
    await imageSync.addImagesToNote(note.id, [makeImageFile()], false);

    const user = userEvent.setup();
    renderApp('/');

    await user.click(await screen.findByTestId('note-card'));
    // Navigates to the full-screen place detail.
    await user.click(await screen.findByRole('button', { name: /Xoá/ }));

    const confirm = await screen.findByRole('dialog', { name: 'Xoá quán?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá' }));

    await waitFor(async () => {
      expect(await db.getAllNotes()).toHaveLength(0);
    });
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(0);
  });
});

describe('dashboard search and filters', () => {
  it('searches by place name case-insensitively and filters by status', async () => {
    await db.saveNote(makeNote({ placeName: 'Phở Hà Nội', status: 'not_visited' }));
    await db.saveNote(makeNote({ placeName: 'Cơm Sài Gòn', status: 'visited', revisitScore: 70 }));

    const user = userEvent.setup();
    renderApp('/');

    expect(await screen.findAllByTestId('note-card')).toHaveLength(2);

    await user.type(screen.getByLabelText('Tìm theo tên quán'), 'phở hà');
    await waitFor(() => expect(screen.getAllByTestId('note-card')).toHaveLength(1));

    await user.clear(screen.getByLabelText('Tìm theo tên quán'));
    await user.click(screen.getByRole('button', { name: 'Đã đến' }));
    await waitFor(() => {
      expect(screen.getAllByTestId('note-card')).toHaveLength(1);
      expect(screen.getByText('Cơm Sài Gòn')).toBeInTheDocument();
    });
  });

  it('shows the empty state when there are no notes', async () => {
    renderApp('/');
    expect(await screen.findByText(/Chưa có quán nào/)).toBeInTheDocument();
  });
});
