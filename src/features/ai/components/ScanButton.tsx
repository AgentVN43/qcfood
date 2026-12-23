import { useRef, useState } from 'react';
import { Loader2, ScanLine, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AiUnavailableError,
  extractFromImage,
  isAiConfigured,
  type ExtractKind,
} from '../services/aiExtract';
import type { ExtractedFields } from '../services/aiExtract';

export interface ScanButtonProps {
  kind: ExtractKind;
  label: string;
  /** What the sheet says it is reading, for the status line. */
  busyLabel?: string;
  /** A small button beside a field, for a form where scanning is the extra. */
  compact?: boolean;
  onResult: (fields: ExtractedFields, file: File) => void;
}

/**
 * Picks one image and sends it to the Worker to be read. It is a prefill, not
 * an import: the caller drops the result into a form the user still checks.
 * When the server has no AI configured the button simply stops offering itself
 * rather than failing on every tap.
 */
export function ScanButton({ kind, label, busyLabel, compact = false, onResult }: ScanButtonProps) {
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hidden, setHidden] = useState(!isAiConfigured());

  const scan = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const fields = await extractFromImage(kind, file, file.type);
      onResult(fields, file);
    } catch (e) {
      if (e instanceof AiUnavailableError) {
        // Nothing the user can do about it — take the button away quietly.
        setHidden(true);
        return;
      }
      setError(e instanceof Error ? e.message : 'Không đọc được ảnh.');
    } finally {
      setBusy(false);
    }
  };

  if (hidden) return null;

  return (
    <div className="space-y-1.5">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          void scan(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <Button
        type="button"
        {...(compact
          ? { variant: 'ghost' as const, size: 'sm' as const, className: 'text-primary' }
          : { variant: 'accent' as const, className: 'w-full' })}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <ScanLine className="h-4 w-4" aria-hidden="true" />
        )}
        {busy ? (busyLabel ?? 'Đang đọc ảnh…') : label}
      </Button>
      {!compact && (
        <p className="flex items-start gap-1 text-xs text-muted-foreground">
          <Sparkles className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          AI đọc ảnh và điền sẵn — bạn kiểm lại trước khi lưu.
        </p>
      )}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
