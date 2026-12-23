import { AlertTriangle, Bookmark, Clock, Plus, UndoDot } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { PlaceThumb } from '@/components/PlaceThumb';
import { placeGroup } from '@/lib/placeTypes';
import { travelCategory } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';
import { isNoteFailed, isNotePending, type FoodNote, type RatingSummary } from '@/types';

export interface PlaceCardProps {
  place: FoodNote;
  typeName: string;
  destinationName: string;
  /** Dish names, already resolved; the first two are shown. */
  dishes: readonly string[];
  ratingSummary?: RatingSummary;
  visited: boolean;
  saved: boolean;
  /** Offline: neither saving nor adding to a trip can be written. */
  disabled?: boolean;
  onOpen: () => void;
  /** Both absent without an account: there is no list or trip to add to. */
  onToggleSaved?: () => void;
  onAddToTrip?: () => void;
}

const ROUND =
  'relative z-10 flex h-10 w-10 items-center justify-center rounded-full border disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

/**
 * A place in any list, as the prototype's place card: photo, what it is, and the
 * two things to do with it. The name's button stretches over the whole card,
 * so the card is one tap without nesting buttons inside a button.
 */
export function PlaceCard({
  place,
  typeName,
  destinationName,
  dishes,
  ratingSummary,
  visited,
  saved,
  disabled = false,
  onOpen,
  onToggleSaved,
  onAddToTrip,
}: PlaceCardProps) {
  const group = travelCategory(placeGroup(place.categoryId));
  const failed = isNoteFailed(place);
  const pending = !failed && isNotePending(place);

  return (
    <article
      data-testid="note-card"
      className="relative flex gap-3 rounded-2xl border border-border/70 bg-surface p-2.5 shadow-card"
    >
      <div className="relative shrink-0 self-start">
        <PlaceThumb
          place={place}
          fallbackIcon={group.icon}
          fallbackClassName={cn(group.soft, group.text)}
          className="h-[84px] w-[84px] rounded-xl"
        />
        {visited && (
          <span className="absolute bottom-1 left-1 rounded-md bg-success px-1.5 py-0.5 text-[10px] font-bold text-white">
            Đã đến
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
        <div>
          <div className="flex items-start justify-between gap-1.5">
            <h2 className="min-w-0 text-sm font-bold leading-snug">
              <button
                type="button"
                onClick={onOpen}
                className="line-clamp-2 break-words text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary"
              >
                {place.placeName}
              </button>
            </h2>
            <Badge variant="secondary" className="max-w-[45%] shrink-0">
              <group.icon className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{typeName}</span>
            </Badge>
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {(failed || pending) && (
              <Badge
                variant={failed ? 'destructive' : 'warning'}
                data-testid={failed ? 'note-failed-indicator' : 'note-pending-indicator'}
              >
                {failed ? (
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Clock className="h-3 w-3" aria-hidden="true" />
                )}
                {failed ? 'Ảnh upload lỗi' : 'Ảnh chờ upload'}
              </Badge>
            )}
            {ratingSummary && ratingSummary.count > 0 && (
              <Badge variant="success" className="tabular">
                <UndoDot className="h-3 w-3" aria-hidden="true" />
                <span className="sr-only">Muốn quay lại</span>
                {ratingSummary.avg}% · {ratingSummary.count}
              </Badge>
            )}
            {dishes.slice(0, 2).map((dish) => (
              <span
                key={dish}
                className="rounded-md bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-foreground-soft"
              >
                {dish}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-xs text-muted-foreground">{destinationName}</span>
          <div className="flex shrink-0 gap-1.5">
            {onToggleSaved && (
              <button
                type="button"
                aria-pressed={saved}
                aria-label={`Muốn đi: ${place.placeName}`}
                disabled={disabled}
                onClick={onToggleSaved}
                className={cn(
                  ROUND,
                  saved
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-surface-subtle text-muted-foreground'
                )}
              >
                <Bookmark className={cn('h-4 w-4', saved && 'fill-current')} aria-hidden="true" />
              </button>
            )}
            {onAddToTrip && (
              <button
                type="button"
                aria-label={`Thêm ${place.placeName} vào chuyến`}
                disabled={disabled}
                onClick={onAddToTrip}
                className={cn(ROUND, 'border-primary bg-primary text-primary-foreground')}
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
