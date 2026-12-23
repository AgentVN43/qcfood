import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Luggage, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { LoadFailed } from '@/components/LoadFailed';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useToast } from '@/components/Toast';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { TripForm } from '@/features/trips/components/TripForm';
import { useAuth } from '@/hooks/useAuth';
import * as trips from '@/services/tripsService';
import type { Trip } from '@/types';

/** People are managed inside the trip, from the faces on its cover. */
export function TripEditorPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setTrip(undefined);
    setFailed(false);
    trips
      .getTrip(id)
      .then((found) => !cancelled && setTrip(found))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const save = async (input: trips.TripInput) => {
    setBusy(true);
    try {
      await trips.updateTrip(id, input);
      toast('Đã cập nhật chuyến.', 'success');
      navigate(`/trips/${id}`, { replace: true });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được chuyến.', 'error');
      setBusy(false);
    }
  };

  const remove = async () => {
    setConfirmDelete(false);
    setBusy(true);
    try {
      await trips.deleteTrip(id);
      toast('Đã xoá chuyến.', 'success');
      navigate('/trips', { replace: true });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không xoá được chuyến.', 'error');
      setBusy(false);
    }
  };

  // RLS says the same; this only keeps the button away from everyone else.
  const isOwner = trip != null && user?.id === trip.ownerId;

  return (
    <div>
      <ScreenHeader title="Sửa chuyến đi" fallback={`/trips/${id}`} />
      {failed ? (
        <LoadFailed what="chuyến này" onRetry={retry} />
      ) : trip === undefined ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : trip === null ? (
        <EmptyState
          icon={Luggage}
          title="Không mở được chuyến này"
          description="Chuyến đã bị xoá, hoặc mạng đang có vấn đề."
        />
      ) : (
        <TripForm
          key={trip.id}
          trip={trip}
          submitLabel="Lưu thay đổi"
          saving={busy}
          onSubmit={(input) => void save(input)}
          secondary={
            isOwner && (
              <Button
                variant="outline"
                className="text-destructive"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Xoá
              </Button>
            )
          }
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Xoá chuyến?"
        description="Lịch trình, khoản chi và ảnh của cả nhóm trong chuyến này sẽ mất. Địa điểm và lượt đã đến thì còn."
        confirmLabel="Xoá"
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
