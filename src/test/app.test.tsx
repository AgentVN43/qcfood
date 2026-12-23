import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import * as db from '@/db/database';
import * as imageSync from '@/services/imageSync';
import { uploadImage, uploadImageFromLink } from '@/services/imageUpload';
import { makeImageFile, makeNote, resetDb } from './helpers';
import type { UploadedImage } from '@/types';

vi.mock('@/services/imageUpload', () => ({
  uploadImage: vi.fn(),
  uploadImageFromLink: vi.fn(),
  getThumbnailUrl: (url: string) => url,
  getFullUrl: (url: string) => url,
}));

const uploadMock = vi.mocked(uploadImage);

/**
 * Adding a place is a wizard: first say where the place came from, name it, then
 * continue to the details. "Nhập tay" is the path for a place with no link and
 * no fix, which is what these tests exercise.
 */
async function startManualAdd(
  user: ReturnType<typeof userEvent.setup>,
  placeName: string
): Promise<void> {
  // The first test here also pays for loading the screen's own bundle.
  await user.click(
    await screen.findByRole('button', { name: /Nhập tay/ }, { timeout: 5000 })
  );
  await user.type(await screen.findByLabelText(/Tên quán/), placeName);
  await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
}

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
  localStorage.clear();
  uploadMock.mockReset();
  setOnline(true);
});

describe('add note flows', () => {
  it('adds an unvisited note with defaults and no images', async () => {
    const user = userEvent.setup();
    renderApp('/add');

    await startManualAdd(user, 'Phở Thìn');
    await user.click(screen.getByRole('button', { name: /Lưu địa điểm/ }));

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

    await startManualAdd(user, 'Quán A');
    await user.click(screen.getByRole('switch', { name: 'Đã đến' }));
    await user.click(screen.getByRole('button', { name: /Lưu địa điểm/ }));

    expect(await screen.findByText(/chọn điểm quay lại/i)).toBeInTheDocument();
    expect(await db.getAllNotes()).toHaveLength(0);
  });

  it('adds a picture from a link, and says why when it cannot', async () => {
    const fromLink = vi.mocked(uploadImageFromLink);
    fromLink.mockRejectedValueOnce(new Error('Link này mở ra trang web'));
    fromLink.mockResolvedValue(uploadedResult());
    const user = userEvent.setup();
    renderApp('/add');

    // Nobody has been there yet: a picture does not need a visit.
    await startManualAdd(user, 'Bún Chả');

    await user.type(screen.getByLabelText('Link ảnh'), 'quan.jpg');
    await user.click(screen.getByRole('button', { name: 'Thêm link' }));
    expect(screen.getByRole('alert')).toHaveTextContent('http');
    expect(fromLink).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Link ảnh'));
    await user.type(screen.getByLabelText('Link ảnh'), 'https://a.vn/x.jpg{Enter}');
    expect(await screen.findByText('Link này mở ra trang web')).toBeInTheDocument();
    // What was pasted stays, so it can be corrected.
    expect(screen.getByLabelText('Link ảnh')).toHaveValue('https://a.vn/x.jpg');

    await user.click(screen.getByRole('button', { name: 'Thêm link' }));
    expect(await screen.findByTestId('note-image-uploaded')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Lưu địa điểm/ }));

    await screen.findByText('Bún Chả');
    const [saved] = await db.getAllNotes();
    expect(saved!.images).toHaveLength(1);
    expect(saved!.images[0]).toMatchObject({ noteId: saved!.id, syncStatus: 'uploaded' });
    // Filed under the id the place was then saved with.
    expect(fromLink).toHaveBeenLastCalledWith('https://a.vn/x.jpg', saved!.id);
  });

  it('adds a visited note online and uploads images', async () => {
    uploadMock.mockResolvedValue(uploadedResult());
    const user = userEvent.setup();
    renderApp('/add');

    await startManualAdd(user, 'Bún Bò Huế');
    await user.click(screen.getByRole('switch', { name: 'Đã đến' }));
    await user.click(screen.getByRole('button', { name: 'Không quay lại (0)' }));
    await user.upload(screen.getByTestId('gallery-input'), makeImageFile());
    await user.click(screen.getByRole('button', { name: /Lưu địa điểm/ }));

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

    await startManualAdd(user, 'Cơm Tấm Đêm');
    await user.click(screen.getByRole('switch', { name: 'Đã đến' }));
    await user.click(screen.getByRole('button', { name: 'Có quay lại' }));
    await user.click(screen.getByRole('button', { name: '70' }));
    await user.upload(screen.getByTestId('gallery-input'), makeImageFile());
    await user.click(screen.getByRole('button', { name: /Lưu địa điểm/ }));

    await screen.findByText('Cơm Tấm Đêm');
    const notes = await db.getAllNotes();
    expect(notes[0]?.images[0]?.syncStatus).toBe('local_pending');
    expect(await db.getLocalImagesByNoteId(notes[0]!.id)).toHaveLength(1);
    expect(uploadMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('note-pending-indicator')).toBeInTheDocument();
  });
});

describe('edit flow', () => {
  it('changes the group and its tag, dropping what only a food place has', async () => {
    const user = userEvent.setup();
    const note = makeNote({ placeName: 'Nhà nghỉ Mây', mealTimes: ['breakfast'] });
    await db.saveNote(note);
    renderApp(`/note/${note.id}/edit`);

    expect(await screen.findByText('Phù hợp cho bữa')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu trú' }));
    expect(screen.queryByText('Phù hợp cho bữa')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Homestay' }));
    await user.click(screen.getByRole('button', { name: /Cập nhật/ }));

    await waitFor(async () =>
      expect(await db.getNote(note.id)).toMatchObject({
        categoryId: 'type-stay-homestay',
        mealTimes: [],
      })
    );
  });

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

  it('clears the note and score but keeps photos when switching back to not visited', async () => {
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
    expect(updated?.images).toHaveLength(1);
    // Still waiting to upload, so its file has to stay on the device.
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(1);
  });
});

describe('delete flow', () => {
  it('deletes a note and its local pending blobs after confirmation', async () => {
    const note = makeNote({ status: 'visited', revisitScore: 50, placeName: 'Quán xoá' });
    await db.saveNote(note);
    await imageSync.addImagesToNote(note.id, [makeImageFile()], false);

    const user = userEvent.setup();
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Quán xoá' }));
    // Navigates to the full-screen place detail.
    await user.click(await screen.findByRole('button', { name: 'Tuỳ chọn khác' }));
    await user.click(await screen.findByRole('button', { name: 'Xoá địa điểm' }));

    const confirm = await screen.findByRole('dialog', { name: 'Xoá địa điểm?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá' }));

    await waitFor(async () => {
      expect(await db.getAllNotes()).toHaveLength(0);
    });
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(0);
  });
});

describe('finding a place', () => {
  it('searches as you type, ignoring accents, and narrows by group', async () => {
    await db.saveNote(makeNote({ placeName: 'Phở Hà Nội' }));
    await db.saveNote(makeNote({ placeName: 'Khách sạn Sài Gòn', categoryId: 'type-stay-hotel' }));

    const user = userEvent.setup();
    renderApp('/');
    expect(await screen.findAllByTestId('note-card')).toHaveLength(2);
    await user.click(screen.getByRole('link', { name: /Tìm địa điểm/ }));

    const box = await screen.findByLabelText('Từ khoá tìm kiếm');
    await user.type(box, 'pho ha');
    await waitFor(() => expect(screen.getAllByTestId('note-card')).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Xoá từ khoá' }));

    await user.click(await screen.findByRole('button', { name: 'Lưu trú' }));
    expect(screen.getByRole('button', { name: 'Khách sạn Sài Gòn' })).toBeInTheDocument();
    expect(screen.getAllByTestId('note-card')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc Lưu trú' }));
    expect(screen.getAllByTestId('note-card')).toHaveLength(2);
  });

  it('keeps the old search address working', async () => {
    await db.saveNote(makeNote({ placeName: 'Phở Hà Nội', locationAlbumId: 'd1' }));
    renderApp('/destination/d1/results?q=pho');
    expect(await screen.findByLabelText('Từ khoá tìm kiếm')).toHaveValue('pho');
    expect(await screen.findByRole('button', { name: 'Phở Hà Nội' })).toBeInTheDocument();
  });

  it('remembers what led to a place', async () => {
    await db.saveNote(makeNote({ placeName: 'Phở Hà Nội' }));
    const user = userEvent.setup();
    const view = renderApp('/search?q=pho');
    await user.click(await screen.findByRole('button', { name: 'Phở Hà Nội' }));
    view.unmount();
    renderApp('/search');
    expect(await screen.findByRole('button', { name: 'pho' })).toBeInTheDocument();
  });

  it('lists the places you added, with the ones whose photos wait', async () => {
    const waiting = makeNote({ placeName: 'Quán chờ ảnh', status: 'visited', revisitScore: 70 });
    await db.saveNote(waiting);
    await imageSync.addImagesToNote(waiting.id, [makeImageFile()], false);
    await db.saveNote(makeNote({ placeName: 'Quán đủ ảnh' }));

    renderApp('/saved?tab=mine');
    expect(await screen.findAllByTestId('note-card')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Chờ upload' }));
    expect(screen.getAllByTestId('note-card')).toHaveLength(1);
  });

  it('shows the empty state when there are no places', async () => {
    renderApp('/');
    expect(await screen.findByText('Chưa có địa điểm nào')).toBeInTheDocument();
  });
});
