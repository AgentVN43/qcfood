/**
 * The web address of a picture in what someone pasted, or null when there is
 * none. A link copied from a Google Images result points at the results page
 * and carries the real picture in `imgurl`.
 */
export function readImageLink(pasted: string): string | null {
  const url = parseWeb(pasted.trim());
  if (!url) return null;
  if (/(^|\.)google\.[a-z.]+$/.test(url.hostname) && url.pathname === '/imgres') {
    return parseWeb(url.searchParams.get('imgurl') ?? '')?.toString() ?? null;
  }
  return url.toString();
}

function parseWeb(text: string): URL | null {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}
