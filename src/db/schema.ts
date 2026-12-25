import type { DBSchema } from 'idb';
import type {
  Category,
  FoodNote,
  LocalImage,
  LocationAlbum,
  Tombstone,
  VisitStatus,
} from '@/types';

export const DB_NAME = 'food-notebook-db';
export const DB_VERSION = 3;

export interface FoodNotebookDB extends DBSchema {
  notes: {
    key: string;
    value: FoodNote;
    indexes: {
      'by-status': VisitStatus;
      'by-categoryId': string;
      'by-locationAlbumId': string;
      'by-createdAt': number;
    };
  };
  categories: {
    key: string;
    value: Category;
    indexes: { 'by-name': string };
  };
  location_albums: {
    key: string;
    value: LocationAlbum;
    indexes: { 'by-name': string };
  };
  local_images: {
    key: string;
    value: LocalImage;
    indexes: { 'by-noteId': string };
  };
  tombstones: {
    key: string;
    value: Tombstone;
  };
  /**
   * Read-only snapshot of one trip, so the itinerary, expenses and notes still
   * open in a valley with no signal. Written after every successful load; never
   * a source of truth, and never written back to Supabase.
   */
  trip_cache: {
    key: string;
    value: TripSnapshot;
  };
}

/** One trip as it was the last time the device could reach the server. */
export interface TripSnapshot {
  tripId: string;
  savedAt: number;
  /** Shapes are the app's own domain types; `unknown` would need casting anyway. */
  trip: unknown;
  members: unknown[];
  items: unknown[];
  expenses: unknown[];
  /** Added after v3; an older snapshot simply has none. */
  settlements?: unknown[];
  visits?: unknown[];
  places: unknown[];
  destinations: unknown[];
}

const SEED_TIME = 0;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-quan-coc', name: 'Quán cóc', createdAt: SEED_TIME, updatedAt: SEED_TIME },
  { id: 'cat-nha-hang', name: 'Nhà hàng', createdAt: SEED_TIME, updatedAt: SEED_TIME },
  { id: 'cat-buffet', name: 'Buffet', createdAt: SEED_TIME, updatedAt: SEED_TIME },
  { id: 'cat-cafe', name: 'Cafe', createdAt: SEED_TIME, updatedAt: SEED_TIME },
];

export const DEFAULT_LOCATION_ALBUMS: LocationAlbum[] = [
  { id: 'loc-chua-phan-loai', name: 'Chưa phân loại', createdAt: SEED_TIME, updatedAt: SEED_TIME },
  { id: 'loc-tphcm', name: 'TP.HCM', createdAt: SEED_TIME, updatedAt: SEED_TIME },
  { id: 'loc-ha-noi', name: 'Hà Nội', createdAt: SEED_TIME, updatedAt: SEED_TIME },
];

export const DEFAULT_CATEGORY_ID = 'cat-quan-coc';
export const DEFAULT_LOCATION_ALBUM_ID = 'loc-chua-phan-loai';
