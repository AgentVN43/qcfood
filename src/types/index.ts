export type RevisitScore = 0 | 30 | 50 | 70 | 100;
export type VisitStatus = 'not_visited' | 'visited';
export type ImageSyncStatus = 'local_pending' | 'uploading' | 'uploaded' | 'failed';

export interface Category {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface LocationAlbum {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface LocalImage {
  id: string;
  noteId: string;
  file: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: number;
  lastError?: string;
}

export interface UploadedImage {
  fileId: string;
  url: string;
  thumbnailUrl: string;
  name: string;
  size: number;
  uploadedAt: number;
}

export interface NoteImage {
  id: string;
  noteId: string;
  syncStatus: ImageSyncStatus;
  localImageId?: string;
  uploaded?: UploadedImage;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FoodNote {
  id: string;
  mapsUrl: string | null;
  placeName: string;
  categoryId: string;
  locationAlbumId: string;
  status: VisitStatus;
  personalNote: string;
  revisitScore: RevisitScore | null;
  images: NoteImage[];
  createdAt: number;
  updatedAt: number;
}

/** A note is pending if any image is still waiting to reach ImageKit. */
export function isNotePending(note: FoodNote): boolean {
  return note.images.some(
    (img) => img.syncStatus === 'local_pending' || img.syncStatus === 'uploading'
  );
}

/** A note is failed if any image upload has failed. */
export function isNoteFailed(note: FoodNote): boolean {
  return note.images.some((img) => img.syncStatus === 'failed');
}

export const REVISIT_SCORES: RevisitScore[] = [0, 30, 50, 70, 100];

/** Stores that participate in cloud sync. */
export type SyncedStoreName = 'notes' | 'categories' | 'location_albums';

/** Local record of a deletion so it can propagate to the cloud. */
export interface Tombstone {
  /** `${store}:${id}` */
  key: string;
  store: SyncedStoreName;
  id: string;
  deletedAt: number;
}
