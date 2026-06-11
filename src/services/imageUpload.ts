import ImageKit from 'imagekit-javascript';
import imageCompression from 'browser-image-compression';
import type { LocalImage, UploadedImage } from '@/types';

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

let imagekit: ImageKit | null = null;

function getImageKit(): ImageKit {
  if (!imagekit) {
    imagekit = new ImageKit({
      publicKey: requireEnv('VITE_IMAGEKIT_PUBLIC_KEY'),
      urlEndpoint: requireEnv('VITE_IMAGEKIT_URL_ENDPOINT'),
    });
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
  return imageCompression(file as File, {
    maxSizeMB: 1,
    maxWidthOrHeight: 1024,
    useWebWorker: true,
  });
}

export async function uploadImage(localImage: LocalImage): Promise<UploadedImage> {
  const compressed = await compressImage(localImage.file);
  const auth = await fetchAuth();
  const result = await getImageKit().upload({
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

export function getThumbnailUrl(url: string): string {
  return withTransformation(url, 'w-300,h-300,c-at_max');
}

export function getFullUrl(url: string): string {
  return withTransformation(url, 'w-1024,c-at_max');
}

function withTransformation(url: string, tr: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('tr', tr);
    return parsed.toString();
  } catch {
    return url;
  }
}
