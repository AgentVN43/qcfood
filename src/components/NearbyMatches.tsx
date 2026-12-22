import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDistance, type NearbyPlace } from '@/lib/nearby';
import type { FoodNote } from '@/types';

export interface NearbyMatchesProps {
  matches: readonly NearbyPlace[];
  /** Accuracy of the fix these matches were found from, in metres. */
  accuracy?: number | null;
  onPick: (place: FoodNote) => void;
  onDismiss: () => void;
  disabled?: boolean;
}

/**
 * Shown the moment coordinates arrive, before any form: "you are standing next
 * to these — is it one of them?"
 *
 * The wording asks rather than asserts, and "quán mới" stays a plain, always
 * available button. A duplicate costs us one row; blocking a genuinely new place
 * costs us the contribution and the contributor, so the check must never be a wall.
 */
export function NearbyMatches({
  matches,
  accuracy,
  onPick,
  onDismiss,
  disabled = false,
}: NearbyMatchesProps) {
  if (matches.length === 0) return null;

  return (
    <section className="space-y-2 rounded-2xl border border-border bg-surface-subtle p-3">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold">
          {matches.length === 1 ? 'Có phải quán này không?' : 'Bạn đang ở quán nào?'}
        </h3>
        <p className="text-xs text-muted-foreground">
          App đã có sẵn {matches.length === 1 ? 'quán này' : `${matches.length} quán`} ngay gần đây.
          Chọn đúng quán thì khỏi tạo trùng.
        </p>
      </div>

      <ul className="space-y-1.5">
        {matches.map(({ place, metres }) => (
          <li key={place.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(place)}
              className="flex w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left disabled:opacity-60"
            >
              <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{place.placeName}</span>
                <span className="tabular block text-xs text-muted-foreground">
                  {formatDistance(metres)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Button variant="ghost" size="sm" disabled={disabled} onClick={onDismiss}>
        Không, đây là quán mới
      </Button>

      {accuracy != null && accuracy > 60 && (
        <p className="text-xs text-muted-foreground">
          Vị trí đang lệch khoảng {Math.round(accuracy)} m nên danh sách có thể chưa sát.
        </p>
      )}
    </section>
  );
}
