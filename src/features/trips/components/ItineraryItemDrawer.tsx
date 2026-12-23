import { Check, ExternalLink, Footprints, Info, Navigation, Undo2 } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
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

/**
 * Everything you can do to one stop. It keeps the itinerary itself readable:
 * two selects and three icons on every row made the plan look like a form.
 * Choices apply at once, so there is no save button to forget.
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
          <DrawerDescription>{item?.note || 'Đổi ngày, buổi hoặc mở địa điểm.'}</DrawerDescription>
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
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
