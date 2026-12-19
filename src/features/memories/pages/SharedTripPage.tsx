import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Check, Copy, ExternalLink, MapPin, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { travelCategory } from '@/lib/travelCategories';
import { longDate, todayIso } from '@/lib/format';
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

const SLOT_LABEL: Record<string, string> = {
  morning: 'Sáng',
  noon: 'Trưa',
  afternoon: 'Chiều',
  evening: 'Tối',
};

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
  const [signedIn, setSignedIn] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cloneStart, setCloneStart] = useState(todayIso());
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const [found, ctx] = await Promise.all([getSharedTrip(shareCode), getAuthContext()]);
        setTrip(found);
        setSignedIn(ctx !== null);
      } catch {
        setTrip(null);
      }
    })();
  }, [shareCode]);

  const days = useMemo(() => {
    if (!trip) return [];
    const numbers = [
      ...new Set(trip.stops.map((s) => s.dayNumber).filter((n): n is number => n != null)),
    ].sort((a, b) => a - b);
    return numbers.map((dayNumber) => ({
      dayNumber,
      stops: trip.stops.filter((s) => s.dayNumber === dayNumber),
    }));
  }, [trip]);

  const unscheduled = trip?.stops.filter((s) => s.dayNumber == null) ?? [];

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
    return <p className="p-6 text-center text-sm text-muted-foreground">Đang mở lịch trình…</p>;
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

  return (
    <div className="mx-auto min-h-dvh max-w-lg bg-background pb-10">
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
          <h1 className="text-2xl font-bold leading-tight tracking-tight drop-shadow-md">
            {trip.name || 'Chuyến đi'}
          </h1>
          <p className="tabular mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-white/90">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              {longDate(trip.startDate)} – {longDate(trip.endDate)}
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

      <div className="space-y-5 p-4">
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => void copyText()}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Đã chép' : 'Chép lịch trình'}
          </Button>
        </div>

        {trip.stops.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border-strong bg-surface-subtle px-3.5 py-6 text-center text-sm text-muted-foreground">
            Lịch trình này chưa có điểm nào được chốt.
          </p>
        )}

        {days.map(({ dayNumber, stops }) => (
          <section key={dayNumber} className="space-y-2">
            <h2 className="text-base font-semibold tracking-tight">Ngày {dayNumber}</h2>
            <ol className="space-y-2">
              {stops.map((stop, index) => {
                const category = travelCategory(stop.category);
                return (
                  <li
                    key={`${dayNumber}-${index}`}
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
                      <span className="block text-sm font-semibold">
                        {stop.timeSlot && (
                          <span className="mr-1.5 text-muted-foreground">
                            {SLOT_LABEL[stop.timeSlot] ?? ''}
                          </span>
                        )}
                        {stop.name || 'Chưa đặt tên'}
                      </span>
                      {stop.note && (
                        <span className="block text-xs text-muted-foreground">{stop.note}</span>
                      )}
                      {(stop.mapsUrl || (stop.lat != null && stop.lng != null)) && (
                        <a
                          href={
                            stop.mapsUrl ??
                            `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`
                          }
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="mt-1 inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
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
          </section>
        ))}

        {unscheduled.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-base font-semibold tracking-tight">Chưa xếp ngày</h2>
            <ul className="space-y-1.5">
              {unscheduled.map((stop, index) => (
                <li
                  key={`u-${index}`}
                  className="rounded-xl bg-surface-subtle px-3 py-2 text-sm"
                >
                  {stop.name || 'Chưa đặt tên'}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-2 rounded-2xl border border-border/70 bg-surface p-4 shadow-card">
          <h2 className="text-base font-semibold tracking-tight">Chép chuyến này về mình</h2>
          <p className="text-sm text-muted-foreground">
            Tạo một chuyến mới trong tài khoản của bạn với đúng các điểm này — chọn ngày đi của
            bạn, ngân sách và ghi chú của nhóm gốc không được sao chép.
          </p>
          <label className="block text-sm font-medium" htmlFor="clone-start">
            Ngày bắt đầu
          </label>
          <Input
            id="clone-start"
            type="date"
            className="tabular"
            value={cloneStart}
            onChange={(e) => setCloneStart(e.target.value)}
          />
          {signedIn ? (
            <Button className="w-full" disabled={cloning} onClick={() => void clone()}>
              {cloning ? 'Đang chép…' : 'Chép chuyến này'}
            </Button>
          ) : (
            <Button variant="outline" className="w-full" onClick={() => navigate('/')}>
              Đăng nhập để chép chuyến
            </Button>
          )}
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
