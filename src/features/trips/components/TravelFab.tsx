import { Plus } from 'lucide-react';

export interface TravelFabProps {
  onPress: () => void;
  label: string;
  /** Offline: nothing can be added. */
  disabled?: boolean;
}

/**
 * The add button over the bottom nav. One tap opens the form for the open tab.
 *
 * It used to unfold six groups first; every form asks for the group itself now.
 * The label is drawn, not only announced: as a bare "+" people did not find it.
 */
export function TravelFab({ onPress, label, disabled = false }: TravelFabProps) {
  return (
    <div className="fixed bottom-20 right-4 z-50 pb-[env(safe-area-inset-bottom)]">
      <button
        type="button"
        onClick={onPress}
        disabled={disabled}
        aria-label={disabled ? `${label} (cần có mạng)` : label}
        className="flex h-14 items-center justify-center gap-2 rounded-full bg-accent pl-5 pr-6 text-accent-foreground shadow-float-brand transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100 motion-reduce:active:scale-100"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
        <span className="text-sm font-semibold">{label}</span>
      </button>
    </div>
  );
}
