import { useLocalPreview } from '@/hooks/useLocalPreview';
import { getFullUrl } from '@/services/imageUpload';
import type { NoteImage } from '@/types';

/**
 * Resolves a displayable URL for a NoteImage: the ImageKit URL when uploaded
 * (full-size or thumbnail), otherwise a runtime object URL from the local blob.
 */
export function useImageSrc(
  image: NoteImage | undefined,
  variant: 'full' | 'thumb' = 'full'
): string | null {
  const localPreview = useLocalPreview(
    image && image.syncStatus !== 'uploaded' ? image.localImageId : undefined
  );
  if (image?.uploaded) {
    return variant === 'thumb' ? image.uploaded.thumbnailUrl : getFullUrl(image.uploaded.url);
  }
  return localPreview;
}
