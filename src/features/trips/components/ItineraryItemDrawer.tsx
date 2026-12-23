import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Footprints,
  Info,
  Navigation,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Textarea } from '@/components/ui/textarea';
import type { DaySlot } from '@/lib/dayRhythms';
import { cn } from '@/lib/utils';
import type { TimeSlot, TripPlaceItem } from '@/types';

export interface ItineraryItemDrawerProps {
  /** The stop being edited; null closes the sheet. */
  item: TripPlaceItem | null;
  name: string;
  onClose: () => void;
  dayCount: number;
  slots: readonly DaySlot[];
  mapsHref: string | null;
  directionsHref: string | null;
  visited: boolean;
  onMove: (dayNumber: number | null, slot: TimeSlot | null) => void;
  onReturnToInbox: () => void;
  /** Within its own buổi. Absent at that end of it. */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onSaveNote: (note: string) => Promise<void>;
  onRemove: () => void;
  /** Absent when no saved place is behind the stop: nothing to open or check in to. */
  onOpenPlace?: () => void;
  onToggleVisited?: () => void;
  readOnly?: boolean;
}

function Choice({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'h-10 rounded-full border px-3.5 text-sm font-medium disabled:opacity-50',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-surface text-foreground-soft'
      )}
    >
      {children}
    </button>
  );
}

/** The note everyone on the trip reads. Typed text needs a save; a tap does not. */
function StopNote({
  note,
  readOnly,
  onSave,
}: {
  note: string;
  readOnly: boolean;
  onSave: (note: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(note);
  const [saving, setSaving] = useState(false);
  const changed = draft.trim() !== note.trim();

  const save = async () => {
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <label htmlFor="stop-note" className="text-sm font-medium">
        Ghi chú cho cả nhóm
      </label>
      <Textarea
        id="stop-note"
        rows={2}
        value={draft}
        readOnly={readOnly}
        placeholder="VD: nên đặt bàn trước"
        onChange={(event) => setDraft(event.target.value)}
      />
      {changed && (
        <Button size="sm" disabled={readOnly || saving} onClick={() => void save()}>
          {saving ? 'Đang lưu…' : 'Lưu ghi chú'}
        </Button>
      )}
    </div>
  );
}

/** Asks once, in place: a second dialog over a closing sheet is hard to reach. */
function RemoveStop({ readOnly, onRemove }: { readOnly: boolean; onRemove: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        variant="ghost"
        className="w-full text-destructive"
        disabled={readOnly}
        onClick={() => setAsking(true)}
      >
        <Trash2 className="h-4 w-4" /> Xoá khỏi chuyến
      </Button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl bg-surface-subtle p-3" role="alert">
      <p className="text-sm">Xoá điểm này cùng ghi chú và phiếu của cả nhóm?</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => setAsking(false)}>
          Giữ lại
        </Button>
        <Button variant="destructive" disabled={readOnly} onClick={onRemove}>
          Xoá
        </Button>
      </div>
    </div>
  );
}

/**
 * Everything you can do to one stop. It keeps the itinerary itself readable:
 * two selects and three icons on every row made the plan look like a form.
 * Choices apply at once; only the note, being typed, has a save button.
 */
export function ItineraryItemDrawer({
  item,
  name,
  onClose,
  dayCount,
  slots,
  mapsHref,
  directionsHref,
  visited,
  onMove,
  onReturnToInbox,
  onMoveUp,
  onMoveDown,
  onSaveNote,
  onRemove,
  onOpenPlace,
  onToggleVisited,
  readOnly = false,
}: ItineraryItemDrawerProps) {
  const linkClass = cn(buttonVariants({ variant: 'outline' }), 'w-full');
  return (
    <Drawer open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader>
          <DrawerTitle>{name}</DrawerTitle>
          <DrawerDescription>Đổi ngày, buổi, thứ tự hoặc ghi chú.</DrawerDescription>
        </DrawerHeader>

        {item && (
          <div className="space-y-5 overflow-y-auto px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div role="group" aria-label="Ngày" className="space-y-2">
              <p className="text-sm font-medium">Ngày</p>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: dayCount }, (_, i) => i + 1).map((day) => (
                  <Choice
                    key={day}
                    active={item.dayNumber === day}
                    disabled={readOnly}
                    onClick={() => onMove(day, item.timeSlot)}
                  >
                    {`Ngày ${day}`}
                  </Choice>
                ))}
                <Choice
                  active={item.dayNumber == null}
                  disabled={readOnly}
                  onClick={() => onMove(null, item.timeSlot)}
                >
                  Chưa xếp
                </Choice>
              </div>
            </div>

            <div role="group" aria-label="Buổi" className="space-y-2">
              <p className="text-sm font-medium">Buổi</p>
              <div className="flex flex-wrap gap-2">
                {slots.map((slot) => (
                  <Choice
                    key={slot.id}
                    active={item.timeSlot === slot.id}
                    disabled={readOnly}
                    // Tapping the chosen one again clears it.
                    onClick={() =>
                      onMove(item.dayNumber, item.timeSlot === slot.id ? null : slot.id)
                    }
                  >
                    {slot.label}
                  </Choice>
                ))}
              </div>
            </div>

            {(onMoveUp || onMoveDown) && (
              <div role="group" aria-label="Thứ tự trong buổi" className="space-y-2">
                <p className="text-sm font-medium">Thứ tự trong buổi</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" disabled={readOnly || !onMoveUp} onClick={onMoveUp}>
                    <ArrowUp className="h-4 w-4" /> Đi trước
                  </Button>
                  <Button variant="outline" disabled={readOnly || !onMoveDown} onClick={onMoveDown}>
                    <ArrowDown className="h-4 w-4" /> Đi sau
                  </Button>
                </div>
              </div>
            )}

            {/* Keyed by stop, so one stop's unsaved text never shows on another. */}
            <StopNote key={item.id} note={item.note} readOnly={readOnly} onSave={onSaveNote} />

            <div className="grid grid-cols-2 gap-2">
              {mapsHref && (
                <a href={mapsHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" /> Google Maps
                </a>
              )}
              {directionsHref && (
                <a
                  href={directionsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  <Navigation className="h-4 w-4" aria-hidden="true" /> Chỉ đường
                </a>
              )}
              {onOpenPlace && (
                <Button variant="outline" onClick={onOpenPlace}>
                  <Info className="h-4 w-4" /> Xem chi tiết
                </Button>
              )}
              {onToggleVisited && (
                <Button
                  variant={visited ? 'secondary' : 'outline'}
                  aria-pressed={visited}
                  disabled={readOnly}
                  onClick={onToggleVisited}
                >
                  {visited ? <Check className="h-4 w-4" /> : <Footprints className="h-4 w-4" />}
                  Đã đến
                </Button>
              )}
            </div>

            <Button
              variant="ghost"
              className="w-full"
              disabled={readOnly}
              onClick={onReturnToInbox}
            >
              <Undo2 className="h-4 w-4" /> Trả về hộp gom
            </Button>
            <RemoveStop key={`remove-${item.id}`} readOnly={readOnly} onRemove={onRemove} />
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
