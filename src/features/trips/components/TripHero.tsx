import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Pencil, Share2 } from 'lucide-react';
import { formatTripLength } from '@/components/DateRangePicker';
import { formatVnd } from '@/lib/format';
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
  const length = formatTripLength(trip.startDate, trip.endDate);
  const state = budgetState(spent, trip.budget);
  const pct = trip.budget && trip.budget > 0 ? Math.min(100, (spent / trip.budget) * 100) : 0;

  return (
    <header className="relative -mx-4 -mt-4 h-56 overflow-hidden">
      {imageUrl ? (
        <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-primary" />
      )}
      <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/50 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/75 to-transparent" />

      <div className="absolute inset-x-3 top-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Quay lại"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white backdrop-blur-md"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex gap-2">
          {onShare && (
            <button
              type="button"
              onClick={onShare}
              aria-label="Chia sẻ chuyến đi"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white backdrop-blur-md"
            >
              <Share2 className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(`/trips/${trip.id}/edit`)}
            aria-label="Sửa chuyến đi"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white backdrop-blur-md"
          >
            <Pencil className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="absolute inset-x-4 bottom-3 text-white">
        <h1 className="text-2xl font-bold leading-tight tracking-tight drop-shadow-md">
          {trip.name || destinationName || 'Chuyến đi'}
        </h1>
        <p className="tabular mt-1 flex items-center gap-1.5 text-sm text-white/90">
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          {length}
          {destinationName && <span className="text-white/70">· {destinationName}</span>}
        </p>

        <div className="mt-2 flex items-center gap-2">
          {onMembers ? (
            <button
              type="button"
              onClick={onMembers}
              aria-label={`${members.length} người đi cùng — xem và mời thêm`}
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <span className="flex -space-x-2">
                {members.slice(0, 5).map((m) => (
                  <span
                    key={m.id}
                    title={m.displayName}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-white/40 bg-primary text-[11px] font-semibold text-white"
                  >
                    {m.displayName.trim().charAt(0).toUpperCase() || '?'}
                  </span>
                ))}
                {members.length > 5 && (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/40 bg-black/50 text-[11px] font-semibold">
                    +{members.length - 5}
                  </span>
                )}
              </span>
            </button>
          ) : (
            <ul className="flex -space-x-2" aria-label={`${members.length} thành viên`}>
              {members.slice(0, 5).map((m) => (
                <li
                  key={m.id}
                  title={m.displayName}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/40 bg-primary text-[11px] font-semibold text-white"
                >
                  {m.displayName.trim().charAt(0).toUpperCase() || '?'}
                </li>
              ))}
              {members.length > 5 && (
                <li className="flex h-7 w-7 items-center justify-center rounded-full border border-white/40 bg-black/50 text-[11px] font-semibold">
                  +{members.length - 5}
                </li>
              )}
            </ul>
          )}

          {trip.budget !== null && (
            <div className="flex-1">
              <div
                className="h-1.5 overflow-hidden rounded-full bg-white/25"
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
              <p className="tabular mt-1 text-[11px] text-white/90">
                {formatVnd(spent)} / {formatVnd(trip.budget)}
                {state === 'over' && ' · vượt ngân sách'}
              </p>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
