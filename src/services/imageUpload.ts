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

export async function uploadImage(localImage: LocalImage): Promise<UploadedImage> {
  const compressed = await compressImage(localImage.file);
  const auth = await fetchAuth();
  const client = await getImageKit();
  const result = await client.upload({
    file: compressed,
    fileName: localImage.fileName,
    folder: `/food-notes/${localImage.noteId}`,
    tags: ['food-notebook', `note:${localImage.noteId}`],
    useUniqueFileName: true,
    token: auth.token,
    expire: auth.expire,
    signature: auth.signature,
  });
  return {
    fileId: result.fileId,
    url: result.url,
    thumbnailUrl: getThumbnailUrl(result.url),
    name: result.name,
    size: result.size,
    uploadedAt: Date.now(),
  };
}
