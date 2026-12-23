import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, Luggage, Plus } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { TravelFab } from '@/features/trips/components/TravelFab';
import { TripCard } from '@/features/trips/components/TripCard';
import { rankTripsForPicker } from '@/features/trips/utils/tripPicker';
import { useAuth } from '@/hooks/useAuth';
import { useOnReconnect } from '@/hooks/useOnReconnect';
import { todayIso } from '@/lib/format';
import * as places from '@/services/placesService';
import * as trips from '@/services/tripsService';
import type { LocationAlbum, Trip } from '@/types';

/**
 * Every trip, split by whether it is over.
 *
 * The second tab used to be a route drawn from check-ins. It named each finished
 * trip without linking to it, so once a trip ended nobody could get back in to
 * settle the money or import the photos. Check-ins now live under «Đã lưu».
 */
export function TripListPage() {
  const navigate = useNavigate();
  const { configured } = useAuth();
  const [searchParams] = useSearchParams();
  const showPast = searchParams.get('tab') === 'past';

  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  useOnReconnect(reload);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    Promise.all([trips.getMyTrips(), places.getLocationAlbums()])
      .then(([list, dests]) => {
        if (cancelled) return;
        setMyTrips(list);
        setDestinations(dests);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const ranked = rankTripsForPicker(myTrips, todayIso());
  const open = ranked.filter((t) => t.phase !== 'past');
  const past = ranked.filter((t) => t.phase === 'past');
  const shown = showPast ? past : open;

  const create = () => navigate('/trips/new');

  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold">Chuyến đi của tôi</h1>
        {myTrips.length > 0 && (
          <span className="tabular shrink-0 text-sm text-muted-foreground">
            {myTrips.length} hành trình
          </span>
        )}
      </div>

      <Tabs
        variant="segmented"
        label="Nhóm chuyến đi"
        items={[
          { value: 'open', label: 'Sắp tới & đang đi', count: open.length },
          { value: 'past', label: 'Đã đi', count: past.length },
        ]}
      />

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : !configured ? (
        <EmptyState icon={Luggage} title="Đăng nhập để lên kế hoạch cho chuyến đi" />
      ) : failed ? (
        <EmptyState
          icon={Luggage}
          title="Không tải được danh sách chuyến"
          description="Kiểm tra kết nối mạng rồi thử lại."
          action={<Button onClick={reload}>Thử lại</Button>}
        />
      ) : shown.length > 0 ? (
        <div className="space-y-3">
          {shown.map(({ trip, phase }) => (
            <TripCard
              key={trip.id}
              trip={trip}
              phase={phase}
              destination={destinations.find((d) => d.id === trip.destinationId)}
            />
          ))}
        </div>
      ) : showPast ? (
        <EmptyState
          icon={CalendarDays}
          title="Chưa có chuyến nào đã đi"
          description="Chuyến kết thúc sẽ nằm ở đây để bạn xem lại, chia tiền và thêm ảnh."
        />
      ) : (
        <EmptyState
          icon={Luggage}
          title="Chưa có chuyến nào sắp tới"
          description="Chọn nơi đến và ngày đi, rồi gom địa điểm cùng cả nhóm."
          action={
            <Button onClick={create}>
              <Plus className="h-4 w-4" /> Tạo chuyến đi
            </Button>
          }
        />
      )}
      {myTrips.length > 0 && <TravelFab label="Tạo chuyến đi" onPress={create} />}
    </div>
  );
}
