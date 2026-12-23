import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { TRAVEL_CATEGORIES, type TravelCategoryId } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';

export interface TravelFabProps {
  /** Called with the chosen group; the screen decides what to open. */
  onPick?: (category: TravelCategoryId) => void;
  /** Set when there is no group to choose: one tap does the job, no dial. */
  onPress?: () => void;
  label?: string;
  /** Offline: nothing can be added, so the dial does not open. */
  disabled?: boolean;
}

/**
 * Speed-dial over the bottom nav: one tap opens the six travel groups, a second
 * picks one. The dial closes on Escape and on a backdrop tap, so it never traps
 * someone who opened it by accident.
 */
export function TravelFab({
  onPick,
  onPress,
  label = 'Thêm vào chuyến',
  disabled = false,
}: TravelFabProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Đóng menu thêm"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px]"
        />
      )}

      <div className="fixed bottom-20 right-4 z-50 flex flex-col items-end gap-2 pb-[env(safe-area-inset-bottom)]">
        {open &&
          TRAVEL_CATEGORIES.map(({ id, label: name, icon: Icon, text, soft }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setOpen(false);
                onPick?.(id);
              }}
              className="flex items-center gap-2 rounded-full border border-border/70 bg-surface py-1.5 pl-3 pr-1.5 text-sm font-medium shadow-float"
            >
              {name}
              <span className={cn('flex h-9 w-9 items-center justify-center rounded-full', soft, text)}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          ))}

        {/* The label is drawn, not only announced. While it lived in aria-label
            alone the dial was a bare "+" that people — including the person who
            wrote it — did not find, and asked to have built a second time. */}
        <button
          type="button"
          onClick={onPress ?? (() => setOpen((v) => !v))}
          disabled={disabled}
          {...(onPress ? {} : { 'aria-expanded': open })}
          aria-label={disabled ? `${label} (cần có mạng)` : open ? 'Đóng menu thêm' : label}
          className={cn(
            'flex h-14 items-center justify-center gap-2 rounded-full bg-accent text-accent-foreground shadow-float-brand transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100 motion-reduce:active:scale-100',
            open ? 'w-14' : 'pl-5 pr-6'
          )}
        >
          {open ? (
            <X className="h-6 w-6" aria-hidden="true" />
          ) : (
            <>
              <Plus className="h-6 w-6" aria-hidden="true" />
              <span className="text-sm font-semibold">{label}</span>
            </>
          )}
        </button>
      </div>
    </>
  );
}
