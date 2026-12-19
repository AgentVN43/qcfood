import type { PhotoMeta } from '../utils/photoMatcher';

/** A file the user picked, plus whatever EXIF it carried. */
export interface ReadPhoto extends PhotoMeta {
  file: File;
  previewUrl: string;
}

interface ExifResult {
  latitude?: number;
  longitude?: number;
  DateTimeOriginal?: Date | string;
  CreateDate?: Date | string;
}

function toTimestamp(value: Date | string | undefined): number | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  const ms = date.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function validCoord(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  // Exactly 0,0 is the Null Island of broken EXIF, not a place anyone shot.
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

/**
 * Reads GPS and capture time from the photos the user picked. Everything
 * happens in the browser: `exifr` is loaded on demand (it is ~50 kB and most
 * sessions never import photos), the files are never uploaded to read EXIF,
 * and a photo whose metadata is missing or corrupt simply comes back with
 * nulls instead of failing the whole batch.
 */
export async function readPhotos(files: readonly File[]): Promise<ReadPhoto[]> {
  const exifr = await import('exifr');

  return Promise.all(
    files.map(async (file, index) => {
      let takenAt: number | null = null;
      let coords: { lat: number; lng: number } | null = null;
      try {
        const data = (await exifr.parse(file, {
          pick: ['latitude', 'longitude', 'DateTimeOriginal', 'CreateDate'],
        })) as ExifResult | undefined;
        if (data) {
          takenAt = toTimestamp(data.DateTimeOriginal) ?? toTimestamp(data.CreateDate);
          coords = validCoord(data.latitude, data.longitude);
        }
      } catch {
        // A screenshot, a stripped photo, a format exifr doesn't know: fine.
      }
      // Fall back to the file's own modified time, which is usually the
      // download or capture time on a phone.
      if (takenAt == null && Number.isFinite(file.lastModified)) takenAt = file.lastModified;

      return {
        id: `${index}-${file.name}-${file.lastModified}`,
        file,
        previewUrl: URL.createObjectURL(file),
        takenAt,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      };
    })
  );
}

/** Frees the object URLs created by readPhotos. */
export function releasePhotos(photos: readonly ReadPhoto[]): void {
  for (const photo of photos) URL.revokeObjectURL(photo.previewUrl);
}
