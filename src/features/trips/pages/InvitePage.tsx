import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Link2Off, MapPin } from 'lucide-react';
import { AuthForm } from '@/components/AuthForm';
import { formatTripLength } from '@/components/DateRangePicker';
import { EmptyState } from '@/components/EmptyState';
import { SplashScreen } from '@/components/SplashScreen';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { formatDateRange } from '@/lib/format';
import { forgetReturn, pendingReturn, rememberReturn } from '@/lib/pendingReturn';
import { getInvite, joinTrip, type InvitePreview } from '../services/inviteService';

/**
 * An invite link, opened. Outside the auth gate: someone new sees which trip it
 * is and signs up on the same screen, then lands inside the trip.
 */
export function InvitePage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user, loading, signOut } = useAuth();
  const userId = user?.id ?? null;

  const [invite, setInvite] = useState<InvitePreview | null | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');
  const started = useRef(false);

  // Asked again after signing in: only then does it say "you are on it already".
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    setLoadError('');
    getInvite(code)
      .then((found) => {
        if (cancelled) return;
        if (!found) forgetReturn();
        setInvite(found);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(error instanceof Error ? error.message : 'Không tải được lời mời.');
      });
    return () => {
      cancelled = true;
    };
  }, [code, loading, userId, attempt]);

  const enter = useCallback(
    (tripId: string) => {
      forgetReturn();
      navigate(`/trips/${tripId}`, { replace: true });
    },
    [navigate]
  );

  const join = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    setJoining(true);
    setJoinError('');
    try {
      enter(await joinTrip(code));
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : 'Không tham gia được chuyến.');
      setJoining(false);
      started.current = false;
    }
  }, [code, enter]);

  useEffect(() => {
    if (!userId || !invite) return;
    if (invite.tripId) enter(invite.tripId);
    // They signed in here in order to join, so do not ask a second time.
    else if (pendingReturn() === `/invite/${code}`) void join();
  }, [userId, invite, code, enter, join]);

  const goHome = () => {
    forgetReturn();
    navigate('/');
  };

  if (!invite && loadError) {
    return (
      <EmptyState
        icon={Link2Off}
        title="Không mở được lời mời"
        description={loadError}
        action={<Button onClick={() => setAttempt((n) => n + 1)}>Thử lại</Button>}
      />
    );
  }
  if (loading || invite === undefined) return <SplashScreen />;
  if (invite === null) {
    return (
      <EmptyState
        icon={Link2Off}
        title="Link mời không còn hiệu lực"
        description="Link đã hết hạn hoặc bị huỷ. Nhờ người mời gửi lại link mới."
        action={
          <Button variant="outline" onClick={goHome}>
            Về trang chủ
          </Button>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-background">
      <header className="relative flex h-56 flex-col justify-end overflow-hidden bg-primary p-4 text-white">
        {invite.destinationImage && (
          <img
            src={invite.destinationImage}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
        <div className="relative space-y-1">
          <p className="text-sm font-medium text-white/90">
            {invite.ownerName ?? 'Bạn của bạn'} mời bạn vào chuyến
          </p>
          <h1 className="text-2xl font-bold leading-tight">{invite.name || 'Chuyến đi'}</h1>
          <p className="tabular flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/90">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              {formatDateRange(invite.startDate, invite.endDate)} ·{' '}
              {formatTripLength(invite.startDate, invite.endDate)}
            </span>
            {invite.destinationName && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {invite.destinationName}
              </span>
            )}
          </p>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center gap-4 px-6 py-6">
        <p className="text-center text-sm text-muted-foreground">
          Vào chuyến để cùng thêm địa điểm, bỏ phiếu và chia tiền với cả nhóm.
        </p>
        {!user ? (
          <AuthForm
            initialMode="signup"
            returnTo={`/invite/${code}`}
            onAttempt={() => rememberReturn(`/invite/${code}`)}
          />
        ) : (
          <div className="w-full max-w-sm space-y-3 text-center">
            <Button size="lg" className="w-full" disabled={joining} onClick={() => void join()}>
              {joining ? 'Đang vào chuyến…' : 'Tham gia chuyến'}
            </Button>
            {joinError && (
              <p className="text-sm text-destructive" role="alert">
                {joinError}
              </p>
            )}
            <p className="break-words text-xs text-muted-foreground">
              Đang đăng nhập: {user.email}
            </p>
            <div className="flex justify-center gap-2">
              <Button variant="ghost" size="sm" disabled={joining} onClick={() => void signOut()}>
                Dùng tài khoản khác
              </Button>
              <Button variant="ghost" size="sm" disabled={joining} onClick={goHome}>
                Để sau
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
