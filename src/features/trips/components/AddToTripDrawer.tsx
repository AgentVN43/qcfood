import { useEffect, useState } from 'react';
import { Check, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { shortDate, todayIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Trip } from '@/types';
import { rankTripsForPicker, type TripPhase } from '../utils/tripPicker';

export interface AddToTripDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The place being added; only its name is shown. */
  placeName: string;
  /** Says who will be able to see it once it is in a trip. */
  isPrivate?: boolean;
  trips: Trip[];
  /** Trips that already hold this place — offered as a way out, not a dead end. */
  tripIdsWithPlace: Set<string>;
  loading: boolean;
  onAdd: (tripId: string) => Promise<void>;
  /** Opens the trip wizard when there is nowhere to add the place yet. */
  onCreateTrip: () => void;
}

const PHASE_LABEL: Record<TripPhase, string> = {
  ongoing: 'Đang đi',
  upcoming: 'Sắp đi',
  past: 'Đã đi',
};

/**
 * Sends a saved place to a trip's Shared Inbox, so the group votes on it like
 * anything else someone throws in. Adding straight to the itinerary would give
 * one person a way to skip the group — the same place would arrive by two
 * different rules depending on which screen it came from.
 */
export function AddToTripDrawer({
  open,
  onOpenChange,
  placeName,
  isPrivate = false,
  trips,
  tripIdsWithPlace,
  loading,
  onAdd,
  onCreateTrip,
}: AddToTripDrawerProps) {
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const ranked = rankTripsForPicker(trips, todayIso());

  useEffect(() => {
    if (open) {
      setError('');
      setSaving(null);
    }
  }, [open]);

  const add = async (tripId: string) => {
    setError('');
    setSaving(tripId);
    try {
      await onAdd(tripId);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thêm được vào chuyến.');
    } finally {
      setSaving(null);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Thêm vào chuyến</DrawerTitle>
          <p className="text-sm text-muted-foreground">
            “{placeName}” sẽ vào hộp gom của chuyến để cả nhóm bỏ phiếu.
            {isPrivate && ' Địa điểm này riêng tư nên chỉ thành viên chuyến xem được.'}
          </p>
        </DrawerHeader>

        <div className="space-y-2 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {loading ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Đang tải chuyến của bạn…
            </p>
          ) : ranked.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-muted-foreground">Bạn chưa có chuyến nào.</p>
              <Button className="mt-3" onClick={onCreateTrip}>
                <Plus className="h-4 w-4" />
                Tạo chuyến mới
              </Button>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {ranked.map(({ trip, phase }) => {
                const already = tripIdsWithPlace.has(trip.id);
                return (
                  <li key={trip.id}>
                    <button
                      type="button"
                      disabled={already || saving !== null}
                      onClick={() => void add(trip.id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-2xl border border-border/70 bg-surface p-3.5 text-left shadow-card transition-transform',
                        already
                          ? 'opacity-60'
                          : 'active:scale-[0.99] motion-reduce:active:scale-100'
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{trip.name}</span>
                        <span className="tabular block truncate text-xs text-muted-foreground">
                          {PHASE_LABEL[phase]} · {shortDate(trip.startDate)} –{' '}
                          {shortDate(trip.endDate)}
                        </span>
                      </span>
                      {already ? (
                        <span className="flex shrink-0 items-center gap-1 text-xs text-success">
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Đã có
                        </span>
                      ) : saving === trip.id ? (
                        <Loader2
                          className="h-4 w-4 shrink-0 animate-spin text-muted-foreground"
                          aria-hidden="true"
                        />
                      ) : (
                        <Plus className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
