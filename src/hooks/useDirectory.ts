import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/hooks/useAuth';
import { useOnReconnect } from '@/hooks/useOnReconnect';
import { visitsOf, type Visit } from '@/lib/visited';
import * as checkins from '@/services/checkinsService';
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import * as wishlist from '@/services/wishlistService';
import type { Category, FoodNote, LocationAlbum, RatingSummary, Tag } from '@/types';

export interface DirectoryData {
  /** Every place this person can see, newest first. */
  places: FoodNote[];
  /** The ones they added. */
  mine: FoodNote[];
  visits: Visit[];
  visitedIds: ReadonlySet<string>;
  /** «Muốn đi» as it was when the screen opened, so un-saving can be undone. */
  wantedIds: ReadonlySet<string>;
  /** «Muốn đi» or «Đã đến» could not be read: say so rather than show none. */
  personalFailed: boolean;
  destinations: LocationAlbum[];
  categories: Category[];
  tags: Tag[];
}

export interface Directory {
  data: DirectoryData | null;
  failed: boolean;
  reload: () => void;
  summaries: Record<string, RatingSummary>;
  savedIds: ReadonlySet<string>;
  /** The place whose bookmark is being written. */
  savingId: string | null;
  toggleSaved: (place: FoodNote) => Promise<void>;
}

const newestFirst = (a: FoodNote, b: FoodNote) => b.createdAt - a.createdAt;

/**
 * The places and everything a place card says about them, for every screen that
 * lists places. One loader, so a card carries the same facts wherever it is.
 */
export function useDirectory(): Directory {
  const { toast } = useToast();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [data, setData] = useState<DirectoryData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [summaries, setSummaries] = useState<Record<string, RatingSummary>>({});
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    let personalFailed = false;
    /** Extra facts on a card must not take the whole list down. */
    const personal = <T,>(request: Promise<T>, none: T): Promise<T> =>
      request.catch(() => {
        personalFailed = true;
        return none;
      });

    Promise.all([
      places.getVisiblePlaces(),
      // Its own request, not a filter: it also mirrors them for offline reading.
      places.getMyNotes(),
      places.getLocationAlbums(),
      places.getCategories(),
      places.getTags().catch((): Tag[] => []),
      personal(wishlist.getMyWishlistIds(), new Set<string>()),
      personal(checkins.getMyCheckins(), []),
    ])
      .then(([visible, mine, destinations, categories, tags, wantedIds, myCheckins]) => {
        if (cancelled) return;
        const visits = visitsOf(visible, myCheckins, userId);
        setSavedIds(wantedIds);
        setData({
          places: [...visible].sort(newestFirst),
          mine: [...mine].sort(newestFirst),
          visits,
          visitedIds: new Set(visits.map((v) => v.place.id)),
          wantedIds,
          personalFailed,
          destinations,
          categories,
          tags,
        });
        reviews
          .getRatingSummaries(visible.map((p) => p.id))
          .then((next) => !cancelled && setSummaries(next))
          .catch(() => undefined);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const toggleSaved = async (place: FoodNote) => {
    const next = !savedIds.has(place.id);
    setSavingId(place.id);
    try {
      if (next) await wishlist.addToWishlist(place.id);
      else await wishlist.removeFromWishlist(place.id);
      setSavedIds((current) => {
        const ids = new Set(current);
        if (next) ids.add(place.id);
        else ids.delete(place.id);
        return ids;
      });
      toast(next ? 'Đã lưu vào “Muốn đi”.' : 'Đã bỏ lưu. Bấm lại để lưu tiếp.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được thay đổi.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  useOnReconnect(reload);
  return { data, failed, reload, summaries, savedIds, savingId, toggleSaved };
}
