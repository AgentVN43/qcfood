import { useCallback, useMemo, useState } from 'react';
import { Camera, ImagePlus, MapPin, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { Lightbox } from '@/components/Lightbox';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmInline } from '@/components/ui/confirm-inline';
import { localIso, longDate, shortDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getThumbnailUrl } from '@/services/imageUpload';
import type { NoteImage } from '@/types';
import type { TripMemory } from '../services/memoriesService';
import { feelingOf } from '../utils/feelings';

export interface MemoriesTabProps {
  memories: TripMemory[];
  /** ISO date of each day of the trip, index 0 = day 1. */
  dayDates: readonly string[];
  /** Resolves a stop id to its name, for the caption on each photo. */
  stopName: (tripPlaceId: string) => string | undefined;
  myUserId: string | null;
  onImport: () => void;
  onRemove: (memory: TripMemory) => void;
  /** Offline: photos can be looked at, not added or removed. */
  readOnly?: boolean;
}

/** A day of photos is often dozens: this many first, the rest on request. */
const FOLD_AT = 6;

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

const asImage = (memory: TripMemory): NoteImage => ({
  id: memory.id,
  noteId: memory.tripId,
  syncStatus: 'uploaded',
  uploaded: memory.image,
  createdAt: memory.createdAt,
  updatedAt: memory.createdAt,
});

/** The words under a photo opened full screen. */
function MemoryCaption({
  memory,
  place,
  onRemove,
}: {
  memory: TripMemory;
  place: string | undefined;
  onRemove?: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const feeling = feelingOf(memory.feeling);
  return (
    <div className="space-y-2">
      {place && <p className="font-semibold">{place}</p>}
      <p className="tabular flex items-center justify-center gap-2 text-xs text-white/80">
        {memory.takenAt && new Date(memory.takenAt).toLocaleString('vi-VN')}
        {feeling && <Badge className={feeling.className}>{feeling.label}</Badge>}
      </p>
      {onRemove &&
        (asking ? (
          <ConfirmInline
            message="Xoá ảnh này khỏi album của cả nhóm?"
            confirmLabel="Xoá ảnh"
            onCancel={() => setAsking(false)}
            onConfirm={onRemove}
          />
        ) : (
          <Button
            variant="ghost"
            className="text-white hover:bg-white/15"
            onClick={() => setAsking(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Xoá ảnh
          </Button>
        ))}
    </div>
  );
}

/** The trip's photo journal, laid out as SCR-19: tiles by day, as it happened. */
export function MemoriesTab({
  memories,
  dayDates,
  stopName,
  myUserId,
  onImport,
  onRemove,
  readOnly = false,
}: MemoriesTabProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());
  const close = useCallback(() => setOpenIndex(null), []);

  const byDay = useMemo(() => {
    const groups = new Map<string, TripMemory[]>();
    const ordered = [...memories].sort(
      (a, b) => (a.takenAt ?? Infinity) - (b.takenAt ?? Infinity) || a.createdAt - b.createdAt
    );
    for (const memory of ordered) {
      const key = memory.takenAt ? localIso(new Date(memory.takenAt)) : '';
      groups.set(key, [...(groups.get(key) ?? []), memory]);
    }
    return [...groups.entries()];
  }, [memories]);

  /** In the order on screen, so swiping goes to the photo that is next to it. */
  const album = useMemo(() => byDay.flatMap(([, items]) => items), [byDay]);
  const images = useMemo(() => album.map(asImage), [album]);

  if (memories.length === 0) {
    return (
      <EmptyState
        icon={Camera}
        title="Chưa có ảnh nào"
        description="Chọn loạt ảnh vừa chụp. App đọc giờ và toạ độ trong ảnh để tự xếp vào từng điểm trong chuyến."
        action={
          <Button onClick={onImport} disabled={readOnly}>
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            Nhập ảnh ngay
          </Button>
        }
      />
    );
  }

  const placeOf = (memory: TripMemory) =>
    memory.tripPlaceId ? (stopName(memory.tripPlaceId) ?? 'Điểm đã xoá') : undefined;

  const dayTitle = (day: string) => {
    if (!day) return 'Không rõ ngày chụp';
    const number = dayDates.indexOf(day) + 1;
    return number > 0 ? `Ngày ${number} · ${shortDate(day)}` : longDate(day);
  };

  return (
    <div className="space-y-5 pb-10">
      <h2 className="text-base font-bold">
        Album kỷ niệm{' '}
        <span className="tabular font-normal text-muted-foreground">({memories.length} ảnh)</span>
      </h2>

      {byDay.map(([day, items]) => {
        // One or two hidden photos are not worth a button.
        const folded = !unfolded.has(day) && items.length > FOLD_AT + 2;
        const shown = folded ? items.slice(0, FOLD_AT) : items;
        return (
          <section key={day || 'no-date'} className="space-y-2">
            <h3 className="tabular text-sm font-semibold text-muted-foreground">
              {dayTitle(day)} ({items.length})
            </h3>
            <ul className="grid grid-cols-2 gap-2.5">
              {shown.map((memory) => {
                const feeling = feelingOf(memory.feeling);
                const place = placeOf(memory);
                return (
                  <li key={memory.id}>
                    <button
                      type="button"
                      aria-label={place ? `Xem ảnh tại ${place}` : 'Xem ảnh'}
                      onClick={() => setOpenIndex(album.indexOf(memory))}
                      className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-surface-subtle text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      <img
                        src={getThumbnailUrl(memory.image.url)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      {memory.takenAt && (
                        <span className="tabular absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                          {timeOf(memory.takenAt)}
                        </span>
                      )}
                      {(place || feeling) && (
                        <span className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1 bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-2 pt-8 text-xs font-medium text-white">
                          {feeling && (
                            <span
                              className={cn('rounded-full px-2 py-0.5 text-[10px]', feeling.className)}
                            >
                              {feeling.label}
                            </span>
                          )}
                          {place && (
                            <span className="flex max-w-full items-center gap-1">
                              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{place}</span>
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {folded && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => setUnfolded((days) => new Set(days).add(day))}
              >
                Xem thêm {items.length - FOLD_AT} ảnh
              </Button>
            )}
          </section>
        );
      })}

      {openIndex !== null && album[openIndex] && (
        <Lightbox
          images={images}
          startIndex={openIndex}
          onClose={close}
          caption={(index) => {
            const memory = album[index];
            return (
              memory && (
                <MemoryCaption
                  key={memory.id}
                  memory={memory}
                  place={placeOf(memory)}
                  // Only the person who posted it may delete it; RLS says so too.
                  {...(myUserId === memory.createdBy && !readOnly
                    ? {
                        onRemove: () => {
                          onRemove(memory);
                          close();
                        },
                      }
                    : {})}
                />
              )
            );
          }}
        />
      )}
    </div>
  );
}
