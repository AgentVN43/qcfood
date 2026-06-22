import { cn } from '@/lib/utils';
import { useImageSrc } from '@/hooks/useImageSrc';
import type { NoteImage } from '@/types';

/**
 * Presentational square image tile (no upload/sync UI). Becomes a button when
 * `onClick` is given so it can open a lightbox.
 */
export function ImageTile({
  image,
  alt = 'Ảnh',
  variant = 'thumb',
  className,
  onClick,
}: {
  image: NoteImage;
  alt?: string;
  variant?: 'full' | 'thumb';
  className?: string;
  onClick?: () => void;
}) {
  const src = useImageSrc(image, variant);
  const content = src ? (
    <img src={src} alt={alt} className="h-full w-full object-cover" loading="lazy" />
  ) : null;
  const classes = cn('aspect-square overflow-hidden rounded-lg bg-muted', className);
  return onClick ? (
    <button type="button" onClick={onClick} className={classes}>
      {content}
    </button>
  ) : (
    <div className={classes}>{content}</div>
  );
}
