import { useEffect, useState } from 'react';
import { AlertTriangle, ClipboardPaste, MapPin } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { isGoogleMapsUrl, isShortMapsUrl, parseGoogleMapsUrl } from '@/services/mapsParser';
import { resolveMapsShortUrl } from '@/services/mapsResolve';

interface MapsSmartInputProps {
  value: string;
  onChange: (mapsUrl: string) => void;
  onPlaceNameParsed: (placeName: string) => void;
  /** Fired with parsed lat/lng (or null) whenever a Maps URL is read/resolved. */
  onCoordinatesParsed?: (coords: { lat: number; lng: number } | null) => void;
  /** Read the link already in `value` once on mount — it was shared in, not typed. */
  readOnMount?: boolean;
}

/**
 * Paste/manual textarea that auto-detects Google Maps URLs and fills the
 * place name when the long URL is parseable. Short URLs are kept verbatim
 * with a warning so the user fills the name manually.
 */
export function MapsSmartInput({
  value,
  onChange,
  onPlaceNameParsed,
  onCoordinatesParsed,
  readOnMount = false,
}: MapsSmartInputProps) {
  const [warning, setWarning] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);

  const handleChange = (raw: string) => {
    onChange(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setWarning(null);
      return;
    }
    if (!isGoogleMapsUrl(trimmed)) {
      setWarning('Không nhận diện được link Google Maps. Bạn có thể nhập tên địa điểm thủ công.');
      return;
    }
    const parsed = parseGoogleMapsUrl(trimmed);
    if (parsed.coordinates) onCoordinatesParsed?.(parsed.coordinates);
    if (parsed.placeName) {
      onPlaceNameParsed(parsed.placeName);
      setWarning(null);
      return;
    }
    if (isShortMapsUrl(trimmed)) {
      // Short links carry no name/coords in the URL — resolve via the Worker.
      void resolveShortLink(trimmed);
      return;
    }
    setWarning('Không đọc được tên địa điểm từ link — hãy nhập tên địa điểm thủ công.');
  };

  // A link shared from Google Maps never fires onChange, so its coordinates were
  // never read and the place could not be put on a trip's map.
  useEffect(() => {
    if (readOnMount) handleChange(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resolveShortLink = async (shortUrl: string) => {
    setResolving(true);
    setWarning('Đang lấy tên địa điểm từ link rút gọn…');
    try {
      const resolved = await resolveMapsShortUrl(shortUrl);
      const parsed = resolved ? parseGoogleMapsUrl(resolved) : null;
      if (parsed?.coordinates) onCoordinatesParsed?.(parsed.coordinates);
      if (parsed?.placeName) {
        onPlaceNameParsed(parsed.placeName);
        setWarning(null);
      } else {
        setWarning('Link rút gọn không lấy được tên địa điểm — hãy nhập tên địa điểm thủ công.');
      }
    } finally {
      setResolving(false);
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) handleChange(text.trim());
      else setWarning('Clipboard trống — hãy copy link rồi thử lại.');
    } catch {
      setWarning('Không đọc được clipboard. Hãy dán thủ công vào ô bên dưới.');
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="maps-url" className="flex items-center gap-1 text-sm font-medium">
          <MapPin className="h-4 w-4 text-primary" />
          Link Google Maps (tuỳ chọn)
        </label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={resolving}
          onClick={() => void pasteFromClipboard()}
        >
          <ClipboardPaste className="h-4 w-4" /> {resolving ? 'Đang xử lý…' : 'Dán link'}
        </Button>
      </div>
      <Textarea
        id="maps-url"
        rows={2}
        placeholder="Dán link Google Maps vào đây…"
        value={value}
        onChange={(event) => handleChange(event.target.value)}
      />
      {warning && (
        <p className="flex items-start gap-1 text-xs text-warning" role="alert">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {warning}
        </p>
      )}
    </div>
  );
}
