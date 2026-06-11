import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '@/db/database';
import * as imageSync from './imageSync';
import { uploadImage } from './imageUpload';
import { makeImageFile, makeNote, resetDb } from '@/test/helpers';
import { isNoteFailed, isNotePending, type UploadedImage } from '@/types';

vi.mock('./imageUpload', () => ({
  uploadImage: vi.fn(),
}));

const uploadMock = vi.mocked(uploadImage);

function uploadedResult(): UploadedImage {
  return {
    fileId: 'file-1',
    url: 'https://ik.imagekit.io/test/a.jpg',
    thumbnailUrl: 'https://ik.imagekit.io/test/a.jpg?tr=w-300%2Ch-300%2Cc-at_max',
    name: 'a.jpg',
    size: 100,
    uploadedAt: Date.now(),
  };
}

beforeEach(async () => {
  await resetDb();
  uploadMock.mockReset();
});

describe('addImagesToNote', () => {
  it('online: uploads each image, marks uploaded, deletes local blob', async () => {
    uploadMock.mockResolvedValue(uploadedResult());
    const note = makeNote({ status: 'visited', revisitScore: 70 });
    await db.saveNote(note);

    const result = await imageSync.addImagesToNote(note.id, [makeImageFile(), makeImageFile()], true);

    expect(result.images).toHaveLength(2);
    expect(result.images.every((img) => img.syncStatus === 'uploaded')).toBe(true);
    expect(result.images.every((img) => img.uploaded?.fileId === 'file-1')).toBe(true);
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(0);
    expect(isNotePending(result)).toBe(false);
  });

  it('offline: keeps blobs and marks local_pending', async () => {
    const note = makeNote({ status: 'visited', revisitScore: 50 });
    await db.saveNote(note);

    const result = await imageSync.addImagesToNote(note.id, [makeImageFile()], false);

    expect(result.images).toHaveLength(1);
    expect(result.images[0]?.syncStatus).toBe('local_pending');
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(1);
    expect(uploadMock).not.toHaveBeenCalled();
    expect(isNotePending(result)).toBe(true);
  });

  it('online failure: marks failed with lastError and keeps the blob', async () => {
    uploadMock.mockRejectedValue(new Error('Network down'));
    const note = makeNote({ status: 'visited', revisitScore: 30 });
    await db.saveNote(note);

    const result = await imageSync.addImagesToNote(note.id, [makeImageFile()], true);

    expect(result.images[0]?.syncStatus).toBe('failed');
    expect(result.images[0]?.lastError).toBe('Network down');
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(1);
    expect(isNoteFailed(result)).toBe(true);
  });

  it('updates note updatedAt on transitions', async () => {
    uploadMock.mockResolvedValue(uploadedResult());
    const note = makeNote({ status: 'visited', revisitScore: 100, updatedAt: 1 });
    await db.saveNote(note);
    const result = await imageSync.addImagesToNote(note.id, [makeImageFile()], true);
    expect(result.updatedAt).toBeGreaterThan(1);
    expect(result.images[0]?.updatedAt).toBeGreaterThan(1);
  });
});

describe('retryImage', () => {
  it('retries a failed image to uploaded and deletes the blob', async () => {
    uploadMock.mockRejectedValueOnce(new Error('boom'));
    const note = makeNote({ status: 'visited', revisitScore: 70 });
    await db.saveNote(note);
    let result = await imageSync.addImagesToNote(note.id, [makeImageFile()], true);
    expect(result.images[0]?.syncStatus).toBe('failed');

    uploadMock.mockResolvedValueOnce(uploadedResult());
    result = await imageSync.retryImage(note.id, result.images[0]!.id);

    expect(result.images[0]?.syncStatus).toBe('uploaded');
    expect(result.images[0]?.lastError).toBeUndefined();
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(0);
  });

  it('retries a local_pending image', async () => {
    const note = makeNote({ status: 'visited', revisitScore: 70 });
    await db.saveNote(note);
    let result = await imageSync.addImagesToNote(note.id, [makeImageFile()], false);
    expect(result.images[0]?.syncStatus).toBe('local_pending');

    uploadMock.mockResolvedValueOnce(uploadedResult());
    result = await imageSync.retryImage(note.id, result.images[0]!.id);
    expect(result.images[0]?.syncStatus).toBe('uploaded');
  });

  it('does not retry an already uploaded image', async () => {
    uploadMock.mockResolvedValue(uploadedResult());
    const note = makeNote({ status: 'visited', revisitScore: 70 });
    await db.saveNote(note);
    let result = await imageSync.addImagesToNote(note.id, [makeImageFile()], true);
    uploadMock.mockClear();

    result = await imageSync.retryImage(note.id, result.images[0]!.id);
    expect(result.images[0]?.syncStatus).toBe('uploaded');
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it('marks failed with a helpful error when the blob is gone', async () => {
    const note = makeNote({ status: 'visited', revisitScore: 70 });
    await db.saveNote(note);
    const result = await imageSync.addImagesToNote(note.id, [makeImageFile()], false);
    const imageId = result.images[0]!.id;
    await db.deleteLocalImage(result.images[0]!.localImageId!);

    const after = await imageSync.retryImage(note.id, imageId);
    expect(after.images[0]?.syncStatus).toBe('failed');
    expect(after.images[0]?.lastError).toContain('Không tìm thấy ảnh gốc');
    expect(uploadMock).not.toHaveBeenCalled();
  });
});

describe('removeImage / removeAllImages', () => {
  it('removes one image and its blob', async () => {
    const note = makeNote({ status: 'visited', revisitScore: 70 });
    await db.saveNote(note);
    const result = await imageSync.addImagesToNote(note.id, [makeImageFile()], false);

    const after = await imageSync.removeImage(note.id, result.images[0]!.id);
    expect(after.images).toHaveLength(0);
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(0);
  });

  it('removes every image when switching back to not_visited', async () => {
    const note = makeNote({ status: 'visited', revisitScore: 70 });
    await db.saveNote(note);
    await imageSync.addImagesToNote(note.id, [makeImageFile(), makeImageFile()], false);

    const after = await imageSync.removeAllImages(note.id);
    expect(after.images).toHaveLength(0);
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(0);
  });
});
