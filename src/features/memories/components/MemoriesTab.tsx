import { useMemo, useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/EmptyState';
import { getThumbnailUrl } from '@/services/imageUpload';
import { longDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Feeling, TripMemory } from '../services/memoriesService';

const FEELING_LABEL: Record<Feeling, { label: string; className: string }> = {
  revisit: { label: 'Đáng quay lại', className: 'bg-success-soft text-success' },
  ok: { label: 'Bình thường', className: 'bg-surface-subtle text-foreground-soft' },
  avoid: { label: 'Né', className: 'bg-destructive-soft text-destructive' },
};

export interface MemoriesTabProps {
  memories: TripMemory[];
  /** Resolves a stop id to its name, for the caption under each day. */
  stopName: (tripPlaceId: string) => string | undefined;
  myUserId: string | null;
  onImport: () => void;
  onRemove: (memory: TripMemory) => void;
  /** Offline: photos can be looked at, not added or removed. */
  readOnly?: boolean;
}

/** The trip's photo journal: a grid per day, newest day last, as it happened. */
export function MemoriesTab({
  memories,
  stopName,
  myUserId,
  onImport,
  onRemove,
  readOnly = false,
}: MemoriesTabProps) {
  const [open, setOpen] = useState<TripMemory | null>(null);

  const byDay = useMemo(() => {
    const groups = new Map<string, TripMemory[]>();
    for (const memory of memories) {
      // Photos with no timestamp sit in their own group at the end.
      const key = memory.takenAt
        ? new Date(memory.takenAt).toISOString().slice(0, 10)
        : '';
      const list = groups.get(key) ?? [];
      list.push(memory);
      groups.set(key, list);
    }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [memories]);

  if (memories.length === 0) {
    return (
      <EmptyState
        icon={Camera}
        title="Chưa có ảnh nào"
        description="Chọn loạt ảnh vừa chụp — app đọc giờ và toạ độ trong ảnh để tự xếp vào từng điểm trong chuyến."
        action={
          <Button onClick={onImport} disabled={readOnly}>
            <ImagePlus className="h-4 w-4" />
            Nhập ảnh
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {memories.length} ảnh trong chuyến
        </p>
        <Button variant="outline" size="sm" onClick={onImport} disabled={readOnly}>
          <ImagePlus className="h-3.5 w-3.5" />
          Nhập ảnh
        </Button>
      </div>

      {byDay.map(([day, items]) => (
        <section key={day || 'no-date'} className="space-y-2">
          <h3 className="tabular text-sm font-semibold tracking-tight text-muted-foreground">
            {day ? longDate(day) : 'Không rõ ngày chụp'}
          </h3>
          <ul className="grid grid-cols-3 gap-1.5">
            {items.map((memory) => (
              <li key={memory.id}>
                <button
                  type="button"
                  onClick={() => setOpen(memory)}
                  className="relative block aspect-square w-full overflow-hidden rounded-xl bg-surface-subtle"
                >
                  <img
                    src={getThumbnailUrl(memory.image.url)}
                    alt={
                      memory.tripPlaceId
                        ? `Ảnh tại ${stopName(memory.tripPlaceId) ?? 'một điểm trong chuyến'}`
                        : 'Ảnh trong chuyến'
                    }
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  {memory.feeling && (
                    <span
                      className={cn(
                        'absolute inset-x-1 bottom-1 truncate rounded-md px-1 py-0.5 text-[10px] font-medium',
                        FEELING_LABEL[memory.feeling].className
                      )}
                    >
                      {FEELING_LABEL[memory.feeling].label}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {open && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh"
          onClick={() => setOpen(null)}
        >
          <img
            src={open.image.url}
            alt=""
            className="m-auto max-h-[70vh] max-w-full rounded-xl object-contain"
          />
          <div
            className="space-y-2 rounded-2xl bg-surface p-4"
            onClick={(e) => e.stopPropagation()}
          >
            {open.tripPlaceId && (
              <p className="text-sm font-semibold">{stopName(open.tripPlaceId) ?? 'Điểm đã xoá'}</p>
            )}
            {open.takenAt && (
              <p className="tabular text-xs text-muted-foreground">
                {new Date(open.takenAt).toLocaleString('vi-VN')}
              </p>
            )}
            {open.feeling && (
              <Badge className={FEELING_LABEL[open.feeling].className}>
                {FEELING_LABEL[open.feeling].label}
              </Badge>
            )}
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setOpen(null)}>
                Đóng
              </Button>
              {/* Only the person who posted it may delete it — RLS says so too. */}
              {myUserId === open.createdBy && (
                <Button
                  variant="destructive"
                  className="flex-1"
                  disabled={readOnly}
                  onClick={() => {
                    onRemove(open);
                    setOpen(null);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  Xoá ảnh
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
