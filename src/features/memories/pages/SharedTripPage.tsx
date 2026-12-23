import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Check, Copy, ExternalLink, MapPin, Users } from 'lucide-react';
import { formatTripLength } from '@/components/DateRangePicker';
import { DayPills, type DayPill } from '@/components/DayPills';
import { EmptyState } from '@/components/EmptyState';
import { LoadFailed } from '@/components/LoadFailed';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { openMapsUrl } from '@/features/trips/utils/directions';
import { travelCategory } from '@/lib/travelCategories';
import { slotLabel } from '@/lib/dayRhythms';
import { datesBetween, formatDateRange, shortDate, todayIso } from '@/lib/format';
import { forgetReturn, rememberReturn } from '@/lib/pendingReturn';
import { cn } from '@/lib/utils';
import { getMyProfile } from '@/services/profileService';
import { getAuthContext } from '@/services/supabase';
import {
  cloneSharedTrip,
  getSharedTrip,
  shareUrl,
  type SharedTrip,
} from '../services/shareService';
import { itineraryToText } from '../utils/itineraryText';

/**
 * The public face of a trip: opens with no account, shows the itinerary as a
 * travel journal, and offers to copy it as text or clone it. Everything here
 * comes from one RPC that returns the itinerary and nothing else — no expenses,
 * no member ids. This route sits outside the auth gate on purpose.
 */
export function SharedTripPage() {
  const { shareCode = '' } = useParams<{ shareCode: string }>();
  const navigate = useNavigate();

  const [trip, setTrip] = useState<SharedTrip | null | undefined>(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cloneStart, setCloneStart] = useState(todayIso());
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoadFailed(false);
    const ctx = await getAuthContext();
    setSignedIn(ctx !== null);
    // Back from signing in, if that is how they came.
    if (ctx) forgetReturn();
    try {
      setTrip(await getSharedTrip(shareCode));
    } catch {
      setLoadFailed(true);
    }
  }, [shareCode]);

  useEffect(() => {
    void load();
  }, [load]);

  const pills = useMemo<DayPill[]>(() => {
    if (!trip) return [];
    const dates = datesBetween(trip.startDate, trip.endDate, 60);
    const count = new Map<number, number>();
    for (const stop of trip.stops) {
      const day = stop.dayNumber ?? 0;
      count.set(day, (count.get(day) ?? 0) + 1);
    }
    return [...count]
      .sort(([a], [b]) => (a || Infinity) - (b || Infinity))
      .map(([day, n]) => {
        const date = dates[day - 1];
        return {
          day,
          label: day ? `Ngày ${day}` : 'Chưa xếp',
          count: n,
          ...(date ? { sub: shortDate(date) } : {}),
        };
      });
  }, [trip]);
  const [chosenDay, setChosenDay] = useState<number | null>(null);
  const day = chosenDay ?? pills[0]?.day ?? 1;
  const stops = trip?.stops.filter((s) => (s.dayNumber ?? 0) === day) ?? [];

  const copyText = async () => {
    if (!trip) return;
    const text = itineraryToText({
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      stops: trip.stops,
      shareLink: shareUrl(shareCode),
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Trình duyệt không cho chép tự động — bạn chọn và chép tay nhé.');
    }
  };

  const clone = async () => {
    setError('');
    setCloning(true);
    try {
      const profile = await getMyProfile();
      const newId = await cloneSharedTrip(
        shareCode,
        cloneStart,
        profile?.displayName || profile?.username || 'Tôi'
      );
      if (newId) navigate(`/trips/${newId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không sao chép được chuyến.');
    } finally {
      setCloning(false);
    }
  };

  if (trip === undefined) {
    if (loadFailed) return <LoadFailed what="lịch trình" onRetry={() => void load()} />;
    return (
      <div className="mx-auto max-w-lg" role="status" aria-label="Đang mở lịch trình">
        <Skeleton className="h-52 rounded-none" />
        <div className="space-y-3 p-4">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (trip === null) {
    return (
      <div className="mx-auto max-w-lg space-y-3 p-6 text-center">
        <h1 className="text-xl font-bold tracking-tight">Link không còn hiệu lực</h1>
        <p className="text-sm text-muted-foreground">
          Chủ chuyến đã tắt chia sẻ, hoặc link bị gõ sai. Xin lại link mới giúp mình nhé.
        </p>
        <Button variant="outline" onClick={() => navigate('/')}>
          Về trang chủ
        </Button>
      </div>
    );
  }

  const length = formatTripLength(trip.startDate, trip.endDate);

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-background">
      <header className="relative h-52 overflow-hidden">
        {trip.destinationImage ? (
          <img
            src={trip.destinationImage}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-primary" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/75 to-transparent" />
        <div className="absolute inset-x-4 bottom-3 text-white">
          <span className="mb-1.5 inline-block rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium backdrop-blur-md">
            Chỉ xem · Không cần tài khoản
          </span>
          <h1 className="text-2xl font-bold leading-tight tracking-tight drop-shadow-md">
            {trip.name || 'Chuyến đi'}
          </h1>
          <p className="tabular mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-white/90">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              {formatDateRange(trip.startDate, trip.endDate)}
              {length && ` · ${length}`}
            </span>
            {trip.destinationName && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {trip.destinationName}
              </span>
            )}
          </p>
          {trip.memberNames.length > 0 && (
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/80">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {trip.memberNames.join(' · ')}
            </p>
          )}
        </div>
      </header>

      <main className="flex-1 space-y-4 p-4">
        {pills.length > 0 && <DayPills items={pills} value={day} onChange={setChosenDay} />}

        {trip.stops.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="Lịch trình đang trống"
            description="Chuyến này chưa có điểm nào được chốt."
          />
        ) : (
          <ol className="space-y-2">
            {stops.map((stop, index) => {
              const category = travelCategory(stop.category);
              // Typed by someone else and shown to the public: never used raw.
              const mapsHref = openMapsUrl(
                stop.mapsUrl,
                null,
                stop.lat != null && stop.lng != null ? { lat: stop.lat, lng: stop.lng } : null
              );
              return (
                <li
                  key={`${day}-${index}`}
                  className="flex items-start gap-3 rounded-2xl border border-border/70 bg-surface p-3.5 shadow-card"
                >
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                      category.soft,
                      category.text
                    )}
                  >
                    <category.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    {stop.timeSlot && (
                      <span className="block text-xs font-medium text-muted-foreground">
                        {slotLabel(stop.timeSlot)}
                      </span>
                    )}
                    <span className="block break-words text-sm font-semibold">
                      {stop.name || 'Chưa đặt tên'}
                    </span>
                    {stop.note && (
                      <span className="block break-words text-xs text-muted-foreground">
                        {stop.note}
                      </span>
                    )}
                    {mapsHref && (
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-primary underline underline-offset-2"
                      >
                        Mở bản đồ
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        <Button variant="ghost" className="w-full" onClick={() => void copyText()}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Đã chép' : 'Chép cả lịch trình dạng chữ'}
        </Button>
      </main>

      <footer className="sticky bottom-0 space-y-2 border-t border-border/70 bg-surface/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-lg">
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {signedIn ? (
          <>
            <div className="flex items-end gap-2.5">
              <div className="w-36 shrink-0 space-y-1">
                <label className="block text-xs font-medium" htmlFor="clone-start">
                  Ngày bạn đi
                </label>
                <Input
                  id="clone-start"
                  type="date"
                  className="tabular"
                  value={cloneStart}
                  onChange={(e) => setCloneStart(e.target.value)}
                />
              </div>
              <Button
                className="min-w-0 flex-1"
                disabled={cloning || !cloneStart}
                onClick={() => void clone()}
              >
                {cloning ? 'Đang sao chép…' : 'Sao chép về chuyến của tôi'}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Thành một chuyến riêng của bạn, không kèm ngân sách và ghi chú của nhóm gốc.
            </p>
          </>
        ) : (
          <Button
            className="w-full"
            onClick={() => {
              rememberReturn(`/t/${shareCode}`);
              navigate('/');
            }}
          >
            Đăng nhập để sao chép lịch trình này
          </Button>
        )}
      </footer>
    </div>
  );
}
