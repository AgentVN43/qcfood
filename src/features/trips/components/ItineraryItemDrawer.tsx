import { useState } from 'react';
import { ChevronRight, ExternalLink, Trash2, Undo2, X } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Textarea } from '@/components/ui/textarea';
import { slotLabel, type DaySlot } from '@/lib/dayRhythms';
import type { TimeSlot, TripPlaceItem } from '@/types';

/** What the sheet changes about a stop, saved together. */
export interface StopChange {
  dayNumber: number | null;
  timeSlot: TimeSlot | null;
  note: string;
}

export interface ItineraryItemDrawerProps {
  /** The stop being edited; null closes the sheet. */
  item: TripPlaceItem | null;
  name: string;
  onClose: () => void;
  dayCount: number;
  slots: readonly DaySlot[];
  mapsHref: string | null;
  onSave: (change: StopChange) => Promise<void>;
  onReturnToInbox: () => void;
  onRemove: () => void;
  /** Absent when no saved place is behind the stop: nothing to open. */
  onOpenPlace?: () => void;
  readOnly?: boolean;
}

const SELECT =
  'flex h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

function StopForm({
  item,
  name,
  dayCount,
  slots,
  mapsHref,
  onSave,
  onReturnToInbox,
  onRemove,
  onOpenPlace,
  readOnly = false,
}: Omit<ItineraryItemDrawerProps, 'item' | 'onClose'> & { item: TripPlaceItem }) {
  // A day the trip no longer has cannot be offered, so it reads as unplaced.
  const [day, setDay] = useState(
    item.dayNumber != null && item.dayNumber <= dayCount ? item.dayNumber : null
  );
  const [slot, setSlot] = useState(item.timeSlot);
  const [note, setNote] = useState(item.note);
  const [saving, setSaving] = useState(false);
  /** Asked in place: a second dialog over a closing sheet is hard to reach. */
  const [asking, setAsking] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ dayNumber: day, timeSlot: slot, note: note.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3.5 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 break-words font-bold">{name}</p>
        {onOpenPlace && (
          <button
            type="button"
            onClick={onOpenPlace}
            className="inline-flex min-h-10 shrink-0 items-center text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Xem địa điểm
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="min-w-0 space-y-1.5">
          <label htmlFor="stop-day" className="text-sm font-medium">
            Ngày
          </label>
          <select
            id="stop-day"
            value={day ?? ''}
            disabled={readOnly}
            onChange={(e) => setDay(e.target.value ? Number(e.target.value) : null)}
            className={SELECT}
          >
            <option value="">Chưa xếp</option>
            {Array.from({ length: dayCount }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                Ngày {n}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0 space-y-1.5">
          <label htmlFor="stop-slot" className="text-sm font-medium">
            Buổi
          </label>
          <select
            id="stop-slot"
            value={slot ?? ''}
            disabled={readOnly}
            onChange={(e) => setSlot(e.target.value || null)}
            className={SELECT}
          >
            <option value="">Chưa rõ buổi</option>
            {slots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
            {/* The trip's rhythm can change under a stop; keep what it had. */}
            {slot && !slots.some((s) => s.id === slot) && (
              <option value={slot}>{slotLabel(slot) || slot}</option>
            )}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="stop-note" className="text-sm font-medium">
          Ghi chú
        </label>
        <Textarea
          id="stop-note"
          rows={2}
          value={note}
          readOnly={readOnly}
          placeholder="VD: nên đặt bàn trước"
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {asking ? (
        <div className="space-y-2 rounded-xl bg-surface-subtle p-3" role="alert">
          <p className="text-sm">Xoá điểm này cùng ghi chú và phiếu của cả nhóm?</p>
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="outline" onClick={() => setAsking(false)}>
              Giữ lại
            </Button>
            <Button variant="destructive" disabled={readOnly} onClick={onRemove}>
              Xoá hẳn
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2.5">
          <Button
            variant="outline"
            className="text-destructive"
            disabled={readOnly || saving}
            onClick={() => setAsking(true)}
          >
            <Trash2 className="h-4 w-4" /> Xoá
          </Button>
          <Button className="flex-1" disabled={readOnly || saving} onClick={() => void save()}>
            {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap justify-between gap-2 border-t border-border/70 pt-2">
        {mapsHref && (
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" /> Google Maps
          </a>
        )}
        <Button variant="ghost" size="sm" disabled={readOnly} onClick={onReturnToInbox}>
          <Undo2 className="h-4 w-4" /> Trả về hộp gom
        </Button>
      </div>
    </div>
  );
}

/**
 * Editing one stop, laid out as SCR-11 of the prototype: the place, when, a
 * note, then delete and save side by side. Been-there and directions are on the
 * card itself, where they are needed on the street.
 */
export function ItineraryItemDrawer({ item, onClose, ...rest }: ItineraryItemDrawerProps) {
  return (
    <Drawer open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="flex items-center justify-between gap-2 pb-2">
          <DrawerTitle>Sửa mục lịch trình</DrawerTitle>
          <DrawerClose
            aria-label="Đóng"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </DrawerClose>
        </DrawerHeader>
        {/* Keyed by stop, so one stop's unsaved text never shows on another. */}
        {item && <StopForm key={item.id} item={item} {...rest} />}
      </DrawerContent>
    </Drawer>
  );
}
