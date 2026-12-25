import { useCallback, useEffect, useRef, useState } from 'react';
import { Footprints, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/Toast';
import { useOnReconnect } from '@/hooks/useOnReconnect';
import { localIso, todayIso } from '@/lib/format';
import { travelCategory } from '@/lib/travelCategories';
import * as checkins from '@/services/checkinsService';
import { getAuthContext } from '@/services/supabase';
import * as trips from '@/services/tripsService';
import type { TripPlaceItem } from '@/types';
import { getTripMembers } from '../services/tripMembersService';
import { getTripPlaces } from '../services/tripPlacesService';
import {
  getTripVisits,
  markArrived,
  markSkipped,
  onTripVisitsChanged,
} from '../services/tripVisitsService';
import { joinNames, missedStops, reachedByMe } from '../utils/tripVisits';

type Missed = { item: TripPlaceItem; names: string[] };

/** Everything still unanswered on the trips being travelled right now. */
async function loadMissed(): Promise<Missed[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const today = todayIso();
  // One day of grace: the last evening is often ticked off the next morning.
  const yesterday = localIso(new Date(Date.now() - 86_400_000));
  const running = (await trips.getMyTrips()).filter(
    (t) => t.startDate <= today && t.endDate >= yesterday
  );
  if (running.length === 0) return [];
  const mine = await checkins.getMyCheckins();
  const perTrip = await Promise.all(
    running.map(async (trip) => {
      const members = await getTripMembers(trip.id);
      if (members.filter((m) => m.userId !== null).length < 2) return [];
      const [items, visits] = await Promise.all([getTripPlaces(trip.id), getTripVisits(trip.id)]);
      const reached = reachedByMe(items, visits, mine, trip, ctx.userId);
      return missedStops(items, visits, members, reached, ctx.userId);
    })
  );
  return perTrip.flat();
}

/**
 * Asked when the app opens, or comes back to the front: a trip-mate has been
 * somewhere on the plan and you have not said whether you have. One at a time,
 * answered in place. Closing it only puts it off until the app is next opened.
 */
export function VisitReminder() {
  const { toast } = useToast();
  const [missed, setMissed] = useState<Missed[]>([]);
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Only the latest load may answer: an earlier one can arrive after it. */
  const run = useRef(0);

  const refresh = useCallback(() => {
    const mine = ++run.current;
    loadMissed()
      .then((next) => {
        if (run.current === mine) setMissed(next);
      })
      // A reminder that could not load is not worth an error message.
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refresh();
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      setHidden(false);
      refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    const stop = onTripVisitsChanged(refresh);
    return () => {
      run.current++;
      document.removeEventListener('visibilitychange', onVisible);
      stop();
    };
  }, [refresh]);
  useOnReconnect(refresh);

  const first = missed[0];
  if (hidden || !first) return null;
  const { item, names } = first;
  const name = item.title || travelCategory(item.travelCategory).label;

  const answer = async (arrived: boolean) => {
    setSaving(true);
    try {
      if (arrived) {
        await markArrived(item.id);
        // The visit to the place itself. Refused for one only its owner can see.
        if (item.placeId) await checkins.checkIn(item.placeId).catch(() => undefined);
        toast(`Đã check-in ${name}.`, 'success');
      } else {
        await markSkipped(item.id);
      }
      setMissed((current) => current.filter((m) => m.item.id !== item.id));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được. Thử lại nhé.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Nhắc check-in"
      className="space-y-2 border-b border-border bg-primary-soft px-4 py-2.5"
    >
      <div className="flex items-start gap-2">
        <Footprints className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p role="status" className="min-w-0 flex-1 break-words text-sm">
          {joinNames(names)} đã đến <strong>{name}</strong>. Bạn đã đến chưa?
          {missed.length > 1 && (
            <span className="text-muted-foreground"> (còn {missed.length - 1} nơi khác)</span>
          )}
        </p>
        <Button
          size="icon"
          variant="ghost"
          className="-mr-2 -mt-2"
          aria-label="Để sau"
          onClick={() => setHidden(true)}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" disabled={saving} onClick={() => void answer(true)}>
          Mình đã đến
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          disabled={saving}
          onClick={() => void answer(false)}
        >
          Mình không đi
        </Button>
      </div>
    </section>
  );
}
