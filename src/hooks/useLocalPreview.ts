import { useEffect, useState } from 'react';
import * as db from '@/db/database';

/**
 * Recreates a runtime-only object URL from a LocalImage blob.
 * Object URLs are never persisted; they are revoked on unmount/change.
 */
export function useLocalPreview(localImageId: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!localImageId) {
      setUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;
    db.getLocalImage(localImageId).then((image) => {
      if (cancelled || !image) return;
      objectUrl = URL.createObjectURL(image.file);
      setUrl(objectUrl);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [localImageId]);

  return url;
}
