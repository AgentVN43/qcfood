import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '@/components/Toast';
import * as album from '../services/albumService';
import { albumLink } from '../utils/albumLink';
import { AlbumLink } from './AlbumLink';

vi.mock('../services/albumService', () => ({
  getMyAlbum: vi.fn(),
  saveMyAlbum: vi.fn(async () => undefined),
}));

const open = () =>
  render(
    <ToastProvider>
      <AlbumLink tripId="t" readOnly={false} />
    </ToastProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(album.getMyAlbum).mockResolvedValue(null);
});

it('takes the link out of shared text, and nothing that is not https', () => {
  expect(albumLink('Đà Lạt 2026 https://photos.app.goo.gl/abc')).toBe('https://photos.app.goo.gl/abc');
  for (const bad of ['', 'photos', 'http://a.b/c', 'javascript:alert(1)']) {
    expect(albumLink(bad)).toBeNull();
  }
});

it('saves a link, opens it, and takes it away again', async () => {
  const user = userEvent.setup();
  open();
  await user.type(await screen.findByLabelText('Link album'), 'javascript:alert(1)');
  await user.click(screen.getByRole('button', { name: 'Lưu link' }));
  expect(screen.getByRole('alert')).toHaveTextContent('https://');
  expect(album.saveMyAlbum).not.toHaveBeenCalled();

  await user.clear(screen.getByLabelText('Link album'));
  await user.type(screen.getByLabelText('Link album'), 'https://photos.app.goo.gl/abc');
  await user.click(screen.getByRole('button', { name: 'Lưu link' }));
  expect(await screen.findByRole('link', { name: 'Mở album' })).toHaveAttribute(
    'href',
    'https://photos.app.goo.gl/abc'
  );

  await user.click(screen.getByRole('button', { name: 'Bỏ link' }));
  await user.click(screen.getByRole('button', { name: 'Bỏ link' }));
  expect(album.saveMyAlbum).toHaveBeenLastCalledWith('t', null);
  expect(await screen.findByLabelText('Link album')).toHaveValue('');
});

it('never makes a button of a link that is not https', async () => {
  vi.mocked(album.getMyAlbum).mockResolvedValue('javascript:alert(1)');
  open();
  expect(await screen.findByRole('button', { name: 'Đổi link' })).toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
