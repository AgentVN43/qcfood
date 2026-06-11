import type { FoodNote, LocalImage, NoteImage } from '@/types';
import * as db from '@/db/database';
import { uploadImage } from './imageUpload';

function newId(): string {
  return crypto.randomUUID();
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Upload thất bại. Kiểm tra kết nối mạng rồi thử lại.';
}

async function patchImage(
  noteId: string,
  imageId: string,
  patch: Partial<NoteImage>
): Promise<FoodNote> {
  const note = await db.getNote(noteId);
  if (!note) throw new Error(`Note not found: ${noteId}`);
  const now = Date.now();
  const images = note.images.map((img) =>
    img.id === imageId ? { ...img, ...patch, updatedAt: now } : img
  );
  // updateNote bumps the parent note's updatedAt on every transition.
  await db.updateNote(noteId, { images });
  const updated = await db.getNote(noteId);
  if (!updated) throw new Error(`Note not found after update: ${noteId}`);
  return updated;
}

async function performUpload(noteId: string, imageId: string, localImage: LocalImage): Promise<FoodNote> {
  await patchImage(noteId, imageId, { syncStatus: 'uploading', lastError: undefined });
  try {
    const uploaded = await uploadImage(localImage);
    const note = await patchImage(noteId, imageId, {
      syncStatus: 'uploaded',
      uploaded,
      lastError: undefined,
    });
    await db.deleteLocalImage(localImage.id);
    return note;
  } catch (error) {
    // Keep the LocalImage blob so manual retry can re-upload it.
    return patchImage(noteId, imageId, { syncStatus: 'failed', lastError: errorMessage(error) });
  }
}

/**
 * Adds files to an existing note. Always persists the blob first; when online
 * each image is uploaded independently, otherwise it stays `local_pending`.
 */
export async function addImagesToNote(
  noteId: string,
  files: File[],
  online: boolean
): Promise<FoodNote> {
  let note = await db.getNote(noteId);
  if (!note) throw new Error(`Note not found: ${noteId}`);

  const pending: Array<{ image: NoteImage; local: LocalImage }> = [];
  const now = Date.now();

  for (const file of files) {
    const localImage: LocalImage = {
      id: newId(),
      noteId,
      file,
      fileName: file.name || `photo-${now}.jpg`,
      mimeType: file.type || 'image/jpeg',
      size: file.size,
      createdAt: now,
    };
    await db.saveLocalImage(localImage);
    const image: NoteImage = {
      id: newId(),
      noteId,
      syncStatus: 'local_pending',
      localImageId: localImage.id,
      createdAt: now,
      updatedAt: now,
    };
    pending.push({ image, local: localImage });
  }

  await db.updateNote(noteId, { images: [...note.images, ...pending.map((p) => p.image)] });
  note = (await db.getNote(noteId)) as FoodNote;

  if (online) {
    for (const { image, local } of pending) {
      note = await performUpload(noteId, image.id, local);
    }
  }
  return note;
}

/** Retries a single image. Only `local_pending` and `failed` images are retried. */
export async function retryImage(noteId: string, imageId: string): Promise<FoodNote> {
  const note = await db.getNote(noteId);
  if (!note) throw new Error(`Note not found: ${noteId}`);
  const image = note.images.find((img) => img.id === imageId);
  if (!image) throw new Error(`Image not found: ${imageId}`);
  if (image.syncStatus !== 'local_pending' && image.syncStatus !== 'failed') {
    return note;
  }
  if (!image.localImageId) {
    return patchImage(noteId, imageId, {
      syncStatus: 'failed',
      lastError: 'Không tìm thấy ảnh gốc trên máy. Hãy xoá ảnh này và thêm lại.',
    });
  }
  const localImage = await db.getLocalImage(image.localImageId);
  if (!localImage) {
    return patchImage(noteId, imageId, {
      syncStatus: 'failed',
      lastError: 'Không tìm thấy ảnh gốc trên máy. Hãy xoá ảnh này và thêm lại.',
    });
  }
  return performUpload(noteId, imageId, localImage);
}

/** Retries every pending/failed image of a note. */
export async function retryAllImages(noteId: string): Promise<FoodNote> {
  let note = await db.getNote(noteId);
  if (!note) throw new Error(`Note not found: ${noteId}`);
  for (const image of note.images) {
    if (image.syncStatus === 'local_pending' || image.syncStatus === 'failed') {
      note = await retryImage(noteId, image.id);
    }
  }
  return note;
}

/** Removes one image from a note, deleting its local blob if any. */
export async function removeImage(noteId: string, imageId: string): Promise<FoodNote> {
  const note = await db.getNote(noteId);
  if (!note) throw new Error(`Note not found: ${noteId}`);
  const image = note.images.find((img) => img.id === imageId);
  if (image?.localImageId) {
    await db.deleteLocalImage(image.localImageId);
  }
  await db.updateNote(noteId, { images: note.images.filter((img) => img.id !== imageId) });
  return (await db.getNote(noteId)) as FoodNote;
}

/** Removes every image (used when a note switches back to not_visited). */
export async function removeAllImages(noteId: string): Promise<FoodNote> {
  const note = await db.getNote(noteId);
  if (!note) throw new Error(`Note not found: ${noteId}`);
  for (const image of note.images) {
    if (image.localImageId) {
      await db.deleteLocalImage(image.localImageId);
    }
  }
  await db.updateNote(noteId, { images: [] });
  return (await db.getNote(noteId)) as FoodNote;
}
