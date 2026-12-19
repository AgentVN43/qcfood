import { getAuthContext } from '@/services/supabase';
import { getResolveEndpoint } from '@/services/mapsResolve';

export type ExtractKind = 'place' | 'receipt';

/** Raw fields from the model — unvalidated on purpose; see aiFields.ts. */
export type ExtractedFields = Record<string, unknown>;

export class AiUnavailableError extends Error {}

/** Derives /extract from the ImageKit auth endpoint: same Worker, same host. */
function extractEndpoint(): string | null {
  const auth = import.meta.env.VITE_IMAGEKIT_AUTH_ENDPOINT as string | undefined;
  if (!auth) return null;
  // getResolveEndpoint already normalises "<worker>/auth" → "<worker>/resolve".
  return getResolveEndpoint(auth).replace(/\/resolve$/, '/extract');
}

export function isAiConfigured(): boolean {
  return extractEndpoint() !== null;
}

/** Reads a file as bare base64 (no data: prefix), for the Worker payload. */
export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.replace(/^data:[^,]*,/, ''));
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Sends one image to the Worker's Gemini endpoint and returns what it read.
 * The caller must treat the result as a draft for the user to confirm — the
 * image is someone else's content and the model's answer is not a fact.
 */
export async function extractFromImage(
  kind: ExtractKind,
  file: Blob,
  mimeType?: string
): Promise<ExtractedFields> {
  const endpoint = extractEndpoint();
  if (!endpoint) throw new AiUnavailableError('Chưa cấu hình dịch vụ AI.');

  const ctx = await getAuthContext();
  if (!ctx) throw new AiUnavailableError('Cần đăng nhập để dùng quét ảnh.');
  const { data } = await ctx.client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new AiUnavailableError('Phiên đăng nhập đã hết hạn.');

  const image = await fileToBase64(file);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      kind,
      image,
      mimeType: (mimeType || (file as File).type || 'image/jpeg').toLowerCase(),
    }),
  });

  if (res.status === 503) throw new AiUnavailableError('Máy chủ chưa bật tính năng AI.');
  if (res.status === 429) throw new Error('Bạn đã dùng hết lượt quét ảnh trong giờ này.');
  if (res.status === 413) throw new Error('Ảnh quá lớn — thử chụp lại nhỏ hơn.');
  if (!res.ok) throw new Error('Không đọc được ảnh. Bạn nhập tay giúp mình nhé.');

  const body = (await res.json()) as { fields?: ExtractedFields };
  return body.fields ?? {};
}
