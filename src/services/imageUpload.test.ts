import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadImageFromLink } from './imageUpload';

const upload = vi.hoisted(() => vi.fn());
vi.mock('imagekit-javascript', () => ({
  default: class {
    upload = upload;
  },
}));

const result = {
  fileId: 'f1',
  url: 'https://ik.imagekit.io/x/quan.jpg',
  name: 'quan.jpg',
  size: 10,
  fileType: 'image',
};

beforeEach(() => {
  vi.stubEnv('VITE_IMAGEKIT_PUBLIC_KEY', 'k');
  vi.stubEnv('VITE_IMAGEKIT_URL_ENDPOINT', 'https://ik.imagekit.io/x');
  vi.stubEnv('VITE_IMAGEKIT_AUTH_ENDPOINT', 'https://worker.test/auth');
  vi.stubGlobal('fetch', async () =>
    Response.json({ token: 't', expire: 1, signature: 's' })
  );
  upload.mockReset().mockResolvedValue(result);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('uploadImageFromLink', () => {
  it('hands the link to ImageKit and keeps the copy, not the link', async () => {
    const image = await uploadImageFromLink('https://a.vn/anh/quan.jpg?w=1', 'p1');
    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({
        file: 'https://a.vn/anh/quan.jpg?w=1',
        fileName: 'quan.jpg',
        folder: '/food-notes/p1',
      })
    );
    expect(image.url).toBe(result.url);
  });

  it('refuses a link that opens a web page', async () => {
    upload.mockResolvedValue({ ...result, fileType: 'non-image' });
    await expect(uploadImageFromLink('https://a.vn/bai-viet', 'p1')).rejects.toThrow(/trang web/);
  });

  it('explains a site that will not give the picture', async () => {
    upload.mockRejectedValue({ message: 'Unable to download' });
    await expect(uploadImageFromLink('https://a.vn/x.jpg', 'p1')).rejects.toThrow(/thử link khác/);
  });
});
