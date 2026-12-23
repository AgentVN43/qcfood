import type { LocalImage, UploadedImage } from '@/types';
import { getThumbnailUrl } from './imageUrls';

// Re-exported so existing imports keep working; the real code lives in
// imageUrls.ts and costs nothing to pull in.
export { getFullUrl, getThumbnailUrl } from './imageUrls';

interface ImageKitAuth {
  token: string;
  expire: number;
  signature: string;
}

function requireEnv(name: string): string {
  const value = import.meta.env[name] as string | undefined;
  if (!value) {
    throw new Error(`Thiếu cấu hình ${name}. Kiểm tra file .env.`);
  }
  return value;
}

type ImageKitClient = { upload: (options: Record<string, unknown>) => Promise<UploadResult> };

interface UploadResult {
  fileId: string;
  url: string;
  name: string;
  size: number;
  fileType?: string;
}

let imagekit: ImageKitClient | null = null;

/**
 * Loads the ImageKit SDK on first upload. It is only needed by someone adding a
 * photo, so it stays out of the bundle everyone downloads.
 */
async function getImageKit(): Promise<ImageKitClient> {
  if (!imagekit) {
    const { default: ImageKit } = await import('imagekit-javascript');
    imagekit = new ImageKit({
      publicKey: requireEnv('VITE_IMAGEKIT_PUBLIC_KEY'),
      urlEndpoint: requireEnv('VITE_IMAGEKIT_URL_ENDPOINT'),
    }) as unknown as ImageKitClient;
  }
  return imagekit;
}

async function fetchAuth(): Promise<ImageKitAuth> {
  const endpoint = requireEnv('VITE_IMAGEKIT_AUTH_ENDPOINT');
  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(`Không lấy được chữ ký upload (HTTP ${response.status}).`);
  }
  return (await response.json()) as ImageKitAuth;
}

export async function compressImage(file: Blob): Promise<Blob> {
  // Same reasoning as the SDK: the compressor is only needed while uploading.
  const { default: imageCompression } = await import('browser-image-compression');
  return imageCompression(file as File, {
    maxSizeMB: 1,
    maxWidthOrHeight: 1024,
    useWebWorker: true,
  });
}

async function send(file: Blob | string, fileName: string, noteId: string): Promise<UploadResult> {
  const auth = await fetchAuth();
  const client = await getImageKit();
  return client.upload({
    file,
    fileName,
    folder: `/food-notes/${noteId}`,
    tags: ['food-notebook', `note:${noteId}`],
    useUniqueFileName: true,
    token: auth.token,
    expire: auth.expire,
    signature: auth.signature,
  });
}

function toUploaded(result: UploadResult): UploadedImage {
  return {
    fileId: result.fileId,
    url: result.url,
    thumbnailUrl: getThumbnailUrl(result.url),
    name: result.name,
    size: result.size,
    uploadedAt: Date.now(),
  };
}

export async function uploadImage(localImage: LocalImage): Promise<UploadedImage> {
  const compressed = await compressImage(localImage.file);
  return toUploaded(await send(compressed, localImage.fileName, localImage.noteId));
}

/**
 * Copies a picture from the web: ImageKit downloads the link itself. We keep the
 * copy, not the link, so it still shows once the other site moves it, and gets
 * thumbnails and offline caching like any photo.
 */
export async function uploadImageFromLink(link: string, noteId: string): Promise<UploadedImage> {
  const lastPart = new URL(link).pathname.split('/').pop() ?? '';
  const fileName = /^[\w-]+\.(jpe?g|png|webp|gif|avif)$/i.test(lastPart) ? lastPart : 'anh-tu-link.jpg';
  let result: UploadResult;
  try {
    result = await send(link, fileName, noteId);
  } catch (error) {
    // Our own errors say what is wrong; the SDK rejects with a plain object.
    if (error instanceof Error) throw error;
    throw new Error('Không lấy được ảnh từ link này. Trang đó có thể chặn tải ảnh, hãy thử link khác.');
  }
  // A link to a web page downloads fine, as a page.
  if (result.fileType === 'non-image') {
    throw new Error('Link này mở ra trang web, không phải ảnh. Hãy sao chép địa chỉ của chính tấm ảnh.');
  }
  return toUploaded(result);
}
