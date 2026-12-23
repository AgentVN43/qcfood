import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { ScreenHeader } from '@/components/ScreenHeader';
import { NoteForm, type SharePrefill } from '@/components/NoteForm';
import { extractFirstUrl, isGoogleMapsUrl, parseGoogleMapsUrl } from '@/services/mapsParser';

/**
 * Web Share Target precedence:
 * 1. `url` param → mapsUrl (+ parsed place name when available)
 * 2. first Google Maps URL inside `text`
 * 3. `title` → placeName
 * Query params are removed from the address bar after being applied.
 */
export function resolveSharePrefill(search: string): SharePrefill {
  const params = new URLSearchParams(search);
  const url = params.get('url');
  const text = params.get('text');
  const title = params.get('title');

  if (url) {
    const parsed = parseGoogleMapsUrl(url);
    return {
      mapsUrl: url,
      placeName: parsed.placeName ?? (title || undefined),
    };
  }

  if (text) {
    const firstUrl = extractFirstUrl(text);
    if (firstUrl && isGoogleMapsUrl(firstUrl)) {
      const parsed = parseGoogleMapsUrl(firstUrl);
      return {
        mapsUrl: firstUrl,
        placeName: parsed.placeName ?? (title || undefined),
      };
    }
  }

  if (title) {
    return { placeName: title };
  }

  return {};
}

export function AddNotePage() {
  const location = useLocation();

  const prefill = useMemo(() => {
    const result = resolveSharePrefill(location.search);
    if (location.search) {
      // The router keeps its place in the history in there.
      window.history.replaceState(window.history.state, '', '/add');
    }
    return result;
    // Only resolve share params once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <ScreenHeader title="Thêm địa điểm" />
      <NoteForm mode="add" prefill={prefill} />
    </div>
  );
}
