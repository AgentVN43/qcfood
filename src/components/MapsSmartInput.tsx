import { useState } from 'react';
import { AlertTriangle, MapPin } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { isGoogleMapsUrl, parseGoogleMapsUrl } from '@/services/mapsParser';

interface MapsSmartInputProps {
  value: string;
  onChange: (mapsUrl: string) => void;
  onPlaceNameParsed: (placeName: string) => void;
}

/**
 * Paste/manual textarea that auto-detects Google Maps URLs and fills the
 * place name when the long URL is parseable. Short URLs are kept verbatim
 * with a warning so the user fills the name manually.
 */
export function MapsSmartInput({ value, onChange, onPlaceNameParsed }: MapsSmartInputProps) {
  const [warning, setWarning] = useState<string | null>(null);

  const handleChange = (raw: string) => {
    onChange(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setWarning(null);
      return;
    }
    if (!isGoogleMapsUrl(trimmed)) {
      setWarning('Không nhận diện được link Google Maps. Bạn có thể nhập tên quán thủ công.');
      return;
    }
    const parsed = parseGoogleMapsUrl(trimmed);
    if (parsed.placeName) {
      onPlaceNameParsed(parsed.placeName);
      setWarning(null);
    } else {
      setWarning('Link rút gọn hoặc không đọc được tên quán — hãy nhập tên quán thủ công.');
    }
  };

  return (
    <div className="space-y-1">
      <label htmlFor="maps-url" className="flex items-center gap-1 text-sm font-medium">
        <MapPin className="h-4 w-4 text-primary" />
        Link Google Maps (tuỳ chọn)
      </label>
      <Textarea
        id="maps-url"
        rows={2}
        placeholder="Dán link Google Maps vào đây…"
        value={value}
        onChange={(event) => handleChange(event.target.value)}
      />
      {warning && (
        <p className="flex items-start gap-1 text-xs text-amber-600" role="alert">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {warning}
        </p>
      )}
    </div>
  );
}
