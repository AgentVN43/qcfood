import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useImageSrc } from '@/hooks/useImageSrc';
import type { NoteImage } from '@/types';

/**
 * Full-screen image viewer. Shows one image at a time with optional prev/next
 * (for a set of images) and a caption (e.g. reviewer + rating). Caller renders
 * it only when there is at least one image.
 */
export function Lightbox({
  images,
  startIndex = 0,
  caption,
  onClose,
}: {
  images: NoteImage[];
  startIndex?: number;
  /** The same words under every image, or words of its own for each. */
  caption?: ReactNode | ((index: number) => ReactNode);
  onClose: () => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const src = useImageSrc(images[index], 'full');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(images.length - 1, i + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [images.length, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh"
      className="fixed inset-0 z-50 flex flex-col bg-black/90"
      onClick={onClose}
    >
      <button
        type="button"
        aria-label="Đóng"
        onClick={onClose}
        className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center p-4"
        onClick={(e) => e.stopPropagation()}
      >
        {images.length > 1 && index > 0 && (
          <button
            type="button"
            aria-label="Ảnh trước"
            onClick={() => setIndex((i) => i - 1)}
            className="absolute left-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        {src && (
          <img src={src} alt="" className="max-h-full max-w-full object-contain" />
        )}
        {images.length > 1 && index < images.length - 1 && (
          <button
            type="button"
            aria-label="Ảnh kế"
            onClick={() => setIndex((i) => i + 1)}
            className="absolute right-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {caption && (
        <div
          className="px-4 pb-8 pt-2 text-center text-sm text-white"
          onClick={(e) => e.stopPropagation()}
        >
          {typeof caption === 'function' ? caption(index) : caption}
        </div>
      )}
    </div>
  );
}
