import { useState, type ReactNode, type UIEvent } from 'react';
import { ArrowLeft, Camera, MapPin, Utensils } from 'lucide-react';
import { useImageSrc } from '@/hooks/useImageSrc';
import { cn } from '@/lib/utils';
import type { NoteImage } from '@/types';

/** For anything floated over the cover, so it reads on any photo. */
export const HERO_BUTTON =
  'flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

function HeroSlide({ image, title }: { image: NoteImage; title: string }) {
  const src = useImageSrc(image, 'full');
  return (
    <div className="h-full w-full shrink-0 snap-center">
      {src && <img src={src} alt={title} className="h-full w-full object-cover" />}
    </div>
  );
}

export interface PlaceHeroProps {
  images: NoteImage[];
  title: string;
  /** Picks the icon that stands in for a missing photo. */
  isFood: boolean;
  onBack: () => void;
  /** Offered on a cover with no photo, to whoever can add one. */
  onAddPhoto?: () => void;
  /** Actions floated opposite the back button. */
  children?: ReactNode;
}

/**
 * The cover of a place: its photos to swipe through, or a branded tile when
 * there are none, so a place without photos does not look unfinished. The
 * page's content sheet overlaps the bottom edge.
 */
export function PlaceHero({ images, title, isFood, onBack, onAddPhoto, children }: PlaceHeroProps) {
  const [index, setIndex] = useState(0);
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };
  const Icon = isFood ? Utensils : MapPin;

  return (
    <div
      className={cn(
        'relative -mx-4 -mt-4 overflow-hidden bg-muted',
        images.length > 0 ? 'h-[34vh]' : 'h-52'
      )}
    >
      {images.length > 0 ? (
        <>
          <div
            onScroll={onScroll}
            className="flex h-full snap-x snap-mandatory overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {images.map((img) => (
              <HeroSlide key={img.id} image={img} title={title} />
            ))}
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 to-transparent" />
        </>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-primary to-primary-hover pb-4 pt-8 text-primary-foreground">
          <Icon className="h-12 w-12" aria-hidden="true" />
          {onAddPhoto ? (
            <button
              type="button"
              onClick={onAddPhoto}
              className="flex h-11 items-center gap-1.5 rounded-full border border-white/40 px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Camera className="h-4 w-4" aria-hidden="true" /> Thêm ảnh
            </button>
          ) : (
            <p className="text-xs font-medium">Chưa có ảnh</p>
          )}
        </div>
      )}

      <div className="absolute inset-x-3 top-3 flex justify-between gap-2">
        <button type="button" aria-label="Quay lại" onClick={onBack} className={HERO_BUTTON}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex gap-2">{children}</div>
      </div>

      {images.length > 1 && (
        <div className="absolute bottom-9 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
          {images.map((img, i) => (
            <span
              key={img.id}
              className={cn(
                'h-1.5 w-1.5 rounded-full transition',
                i === index ? 'bg-white' : 'bg-white/40'
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
