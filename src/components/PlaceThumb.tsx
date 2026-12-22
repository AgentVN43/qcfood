import { Utensils, type LucideIcon } from 'lucide-react';
import { useLocalPreview } from '@/hooks/useLocalPreview';
import { cn } from '@/lib/utils';
import type { FoodNote, NoteImage } from '@/types';

/**
 * Which image stands for a place: an uploaded one if there is one, otherwise a
 * photo still waiting to upload. Pure, so the rule can be tested without a DOM.
 *
 * Uploaded wins even when a local photo was added later: the uploaded one is
 * the copy everyone else in the trip can see, and a thumbnail that only the
 * photographer can see would make the same list look different to each person.
 */
export function pickThumbImage(images: readonly NoteImage[]): {
  uploadedUrl?: string;
  localId?: string;
} {
  const uploaded = images.find((img) => img.syncStatus === 'uploaded');
  if (uploaded?.uploaded) return { uploadedUrl: uploaded.uploaded.thumbnailUrl };
  const local = images.find((img) => img.syncStatus !== 'uploaded' && img.localImageId);
  return local?.localImageId ? { localId: local.localImageId } : {};
}

const SIZES = {
  sm: 'h-10 w-10 rounded-lg',
  md: 'h-12 w-12 rounded-xl',
  lg: 'h-20 w-20 rounded-lg',
} as const;

export interface PlaceThumbProps {
  /** The saved place. Absent → the fallback icon, which is the common case for
   *  an itinerary item someone typed by hand. */
  place?: FoodNote | undefined;
  /** Shown when there is no photo; pass the travel group's icon where there is one. */
  fallbackIcon?: LucideIcon;
  /** Tint classes for the fallback tile, e.g. a travel group's `soft` + `text`. */
  fallbackClassName?: string;
  size?: keyof typeof SIZES;
  className?: string;
}

/**
 * The one place that turns a saved place into a thumbnail.
 *
 * It exists because `useLocalPreview` is a hook: resolving a photo inside a
 * `.map()` over a list would break the rules of hooks, which is why every list
 * on the trip side ended up showing no photo at all. A component per row fixes
 * that, and keeps the "uploaded beats pending beats icon" rule in one spot.
 */
export function PlaceThumb({
  place,
  fallbackIcon: Fallback = Utensils,
  fallbackClassName,
  size = 'md',
  className,
}: PlaceThumbProps) {
  const picked = place ? pickThumbImage(place.images) : {};
  const localPreview = useLocalPreview(picked.localId);
  const src = picked.uploadedUrl ?? localPreview;

  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden',
        SIZES[size],
        src ? 'bg-surface-subtle' : (fallbackClassName ?? 'bg-surface-subtle text-muted-foreground'),
        className
      )}
    >
      {src ? (
        <img
          src={src}
          // Decorative here: the place's name is always next to it in the row,
          // so repeating it would make a screen reader say it twice.
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
        />
      ) : (
        <Fallback className="h-5 w-5" aria-hidden="true" />
      )}
    </span>
  );
}
