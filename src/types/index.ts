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
  /** Optional featured image for the album — an external direct URL. */
  imageUrl?: string;
  createdAt: number;
  updatedAt: number;
}

/** A sub-type tag nested under a category (e.g. "Quán bún" under "Quán ăn địa phương"). */
/**
 * "Loại món" — a flat axis (Bún-Phở-Mỳ, Cơm-Xôi…), not a sub-kind of a venue
 * format. A place holds many of these in `places.tags`. See migration 18.
 */
export interface Tag {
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
  /** Meal occasions this place suits (MealTimeId values). Multi-select. */
  mealTimes: string[];
  /** Dish tag ids («loại món»). A flat axis since migration 18. Multi-select. */
  tags: string[];
  /** Owner of the place (Supabase auth uid). Absent in local-only mode. */
  ownerId?: string;
  /** When true, other users can see and review this place. */
  isPublic: boolean;
  /** Geo coordinates parsed from the Google Maps link (for trip route maps). */
  lat?: number | null;
  lng?: number | null;
  createdAt: number;
  updatedAt: number;
}

/**
 * A planned trip: a date-bounded container that curates a few places from the
 * "Muốn đi" wishlist. May span multiple destinations (places carry their own).
 */
export interface Trip {
  id: string;
  name: string;
  /** Primary destination (LocationAlbum/destination id). Optional. */
  destinationId?: string | null;
  /** Local calendar dates, 'YYYY-MM-DD'. */
  startDate: string;
  endDate: string;
  /** Curated place ids — added from the wishlist, may span destinations. */
  placeIds: string[];
  /**
   * 'planned' opens on the itinerary, 'free' on memories/expenses. One entity,
   * two reading orders — not two kinds of trip.
   */
  mode: TripMode;
  /** The trip's day slots, in order. Empty = the app's standard four. */
  slots: string[];
  /** Planned budget in VND. null = no budget set (no warnings shown). */
  budget: number | null;
  /** Shared free-text notes / checklist for the trip. */
  notes: string;
  /** What the group would do differently, written on the trip's summary. */
  lessons?: string;
  /** Short code behind /t/:shareCode. Present only once sharing is switched on. */
  shareCode?: string | null;
  isShared: boolean;
  /** Owner (Supabase auth uid) — only they can delete the trip. */
  ownerId?: string;
  createdAt: number;
  updatedAt: number;
}

export type TripMode = 'planned' | 'free';
export type TripMemberRole = 'owner' | 'editor';

/** Someone on the trip. `userId` is null for a guest who has no account yet. */
export interface TripMember {
  id: string;
  tripId: string;
  userId: string | null;
  displayName: string;
  role: TripMemberRole;
  createdAt: number;
}

/** One payment made during the trip, split between some of its members. */
export interface TripExpense {
  id: string;
  tripId: string;
  /** VND, always > 0. */
  amount: number;
  description: string;
  /** One of the six travel groups (TravelCategoryId). */
  category: string;
  /** Local calendar date, 'YYYY-MM-DD'. */
  expenseDate: string;
  paidByMemberId: string;
  receiptImage?: UploadedImage | null;
  /** The itinerary stop it was spent at; none for anything added by hand. */
  tripPlaceId?: string | null;
  createdBy?: string | null;
  /** Who owes what for this expense. Shares sum to `amount`. */
  splits: ExpenseSplit[];
  createdAt: number;
  updatedAt: number;
}

export interface ExpenseSplit {
  memberId: string;
  /** VND owed by this member for the expense. */
  shareAmount: number;
}

/** A review of a place by another user (rating + comment + photos). */
export interface Review {
  id: string;
  placeId: string;
  reviewerId: string;
  reviewerName: string;
  comment: string;
  /** Same scale as a place's revisit score: 0 = không quay lại. */
  rating: RevisitScore | null;
  images: NoteImage[];
  createdAt: number;
  updatedAt: number;
}

/** Aggregate of a place's reviews (community signal shown on cards/detail). */
export interface RatingSummary {
  /** Rounded average of the revisit-score ratings. */
  avg: number;
  /** Number of reviews that carried a rating. */
  count: number;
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

/** Meal occasions a place suits — a second axis, independent of category. */
export const MEAL_TIMES = [
  { id: 'breakfast', label: 'Ăn sáng' },
  { id: 'lunch', label: 'Ăn trưa' },
  { id: 'afternoon', label: 'Ăn chiều' },
  { id: 'dinner', label: 'Ăn tối' },
  { id: 'snack', label: 'Ăn vặt' },
] as const;

export type MealTimeId = (typeof MEAL_TIMES)[number]['id'];

export function mealTimeLabel(id: string): string {
  return MEAL_TIMES.find((m) => m.id === id)?.label ?? id;
}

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

/** Where an item sits in the group's decision flow. */
export type TripPlaceStatus = 'inbox' | 'planned' | 'rejected';

/** Coarse part of the day an item is scheduled for. */
/**
 * A slot id within a trip's day. Open on purpose: the set of slots belongs to
 * the trip's rhythm (see `lib/dayRhythms.ts`), not to a global union — a food
 * tour's day has six eating slots. Labels resolve through `slotLabel()`.
 */
export type TimeSlot = string;

export type VoteValue = 'yes' | 'no';

/**
 * One line in a trip's Shared Inbox or itinerary. It either points at a saved
 * place (`placeId`) or stands on its own (a pasted Google Maps link), which is
 * why the title and coordinates live here rather than only on `places`.
 */
export interface TripPlaceItem {
  id: string;
  tripId: string;
  placeId: string | null;
  status: TripPlaceStatus;
  travelCategory: string;
  /** Own title; for a saved place this may be empty and the place's name wins. */
  title: string;
  lat: number | null;
  lng: number | null;
  sourceUrl: string | null;
  note: string;
  dayNumber: number | null;
  timeSlot: TimeSlot | null;
  sortOrder: number;
  /** userId → vote. Only the voter's own key is ever written. */
  votes: Record<string, VoteValue>;
  /** Nothing to pay here, or already written down elsewhere. */
  noExpense: boolean;
  addedBy: string | null;
  createdAt: number;
}
