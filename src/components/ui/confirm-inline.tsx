import { Button } from '@/components/ui/button';

/**
 * "Are you sure?" asked in place. Inside a bottom sheet use this, never
 * `ConfirmDialog`: an open sheet blocks taps on anything outside itself.
 */
export function ConfirmInline({
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  disabled = false,
}: {
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-2 rounded-xl bg-surface-subtle p-3 text-left text-foreground" role="alert">
      <p className="text-sm">{message}</p>
      <div className="grid grid-cols-2 gap-2.5">
        <Button variant="outline" onClick={onCancel}>
          Giữ lại
        </Button>
        <Button variant="destructive" disabled={disabled} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
