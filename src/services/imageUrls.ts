/**
 * ImageKit URL helpers. Separate from imageUpload.ts on purpose: these are two
 * lines of string work used on nearly every screen, while uploading drags in
 * the ImageKit SDK and an image compressor. Keeping them apart stops a photo
 * grid from downloading an uploader it will never run.
 */

function withTransformation(url: string, tr: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('tr', tr);
    return parsed.toString();
  } catch {
    return url;
  }
}

export function getThumbnailUrl(url: string): string {
  return withTransformation(url, 'w-300,h-300,c-at_max');
}

export function getFullUrl(url: string): string {
  return withTransformation(url, 'w-1024,c-at_max');
}
