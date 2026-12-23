import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Plus, Settings, Share2 } from 'lucide-react';
import { useGoBack } from '@/hooks/useGoBack';
import { InitialAvatar } from '@/components/ui/initial-avatar';
import { formatVndShort, shortDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { budgetState } from '@/features/expenses/utils/splitCalculator';
import type { Trip, TripMember } from '@/types';

export interface TripHeroProps {
  trip: Trip;
  members: TripMember[];
  /** Total spent so far, for the budget bar. */
  spent: number;
  destinationName?: string;
  imageUrl?: string;
  onShare?: () => void;
  onMembers?: () => void;
}

/**
 * Full-bleed destination photo with the trip's name, dates, people and budget.
 * Text over the photo always sits on a gradient scrim — contrast can't be
 * measured against an arbitrary image.
 */
export function TripHero({
  trip,
  members,
  spent,
  destinationName,
  imageUrl,
  onShare,
  onMembers,
}: TripHeroProps) {
  const navigate = useNavigate();
  const goBack = useGoBack('/trips');
  const state = budgetState(spent, trip.budget);
  const pct = trip.budget && trip.budget > 0 ? Math.min(100, (spent / trip.budget) * 100) : 0;

  const round =
    'flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80';
  const dot =
    'flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/75 text-[11px] font-bold text-white';

  const stack = (
    <>
      {members.slice(0, 4).map((m) => (
        <InitialAvatar key={m.id} name={m.displayName} className={dot} />
      ))}
      {members.length > 4 && (
        <span className={cn(dot, 'bg-black/50')}>+{members.length - 4}</span>
      )}
    </>
  );

  return (
    <header className="relative -mx-4 -mt-4 flex h-48 flex-col justify-between overflow-hidden px-4 py-3 text-white">
      {imageUrl ? (
        <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-primary" />
      )}
      <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/50 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/75 to-transparent" />

      <div className="relative flex items-center justify-between">
        <button type="button" onClick={goBack} aria-label="Quay lại" className={round}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex gap-2">
          {onShare && (
            <button type="button" onClick={onShare} aria-label="Chia sẻ chuyến đi" className={round}>
              <Share2 className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(`/trips/${trip.id}/edit`)}
            aria-label="Sửa chuyến đi"
            className={round}
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="relative">
        <h1 className="truncate text-xl font-bold leading-tight tracking-tight drop-shadow-md">
          {trip.name || destinationName || 'Chuyến đi'}
        </h1>
        <p className="tabular mt-0.5 flex items-center gap-1.5 text-xs text-white/90">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {[
              trip.startDate === trip.endDate
                ? shortDate(trip.startDate)
                : `${shortDate(trip.startDate)} – ${shortDate(trip.endDate)}`,
              destinationName,
              trip.isShared ? 'Đang chia sẻ link' : 'Riêng tư',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </p>

        <div className="mt-2 flex items-center gap-3">
          {onMembers ? (
            <button
              type="button"
              onClick={onMembers}
              aria-label={`${members.length} người đi cùng — xem và mời thêm`}
              className="flex -space-x-2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              {stack}
              <span className={cn(dot, 'bg-black/50')}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          ) : (
            <div className="flex -space-x-2" role="img" aria-label={`${members.length} thành viên`}>
              {stack}
            </div>
          )}

          {trip.budget !== null && (
            <div className="min-w-0 flex-1">
              <div
                className="h-1.5 overflow-hidden rounded-full bg-white/30"
                role="progressbar"
                aria-valuenow={Math.round(pct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Đã chi so với ngân sách"
              >
                <div
                  className={cn(
                    'h-full rounded-full',
                    state === 'over'
                      ? 'bg-destructive'
                      : state === 'near'
                        ? 'bg-warning-fill'
                        : 'bg-white'
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="tabular mt-1 truncate text-[11px] text-white/90">
                Đã chi {formatVndShort(spent)} / {formatVndShort(trip.budget)}
                {state === 'over' && ' · vượt ngân sách'}
              </p>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
