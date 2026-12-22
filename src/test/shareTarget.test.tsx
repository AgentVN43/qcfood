import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { resolveSharePrefill } from '@/pages/AddNote';
import { resetDb } from './helpers';

vi.mock('@/services/imageUpload', () => ({
  uploadImage: vi.fn(),
  getThumbnailUrl: (url: string) => url,
  getFullUrl: (url: string) => url,
}));

beforeEach(async () => {
  await resetDb();
});

describe('resolveSharePrefill precedence', () => {
  it('1. uses url param as mapsUrl and parses the place name', () => {
    const search =
      '?title=Foo&url=' +
      encodeURIComponent('https://www.google.com/maps/place/B%C3%BAn+Ch%E1%BA%A3/@21.03,105.84,17z');
    const prefill = resolveSharePrefill(search);
    expect(prefill.mapsUrl).toContain('google.com/maps/place');
    expect(prefill.placeName).toBe('Bún Chả');
  });

  it('keeps short url and falls back to title for the name', () => {
    const search =
      '?title=Quán+ngon&url=' + encodeURIComponent('https://maps.app.goo.gl/abc123');
    const prefill = resolveSharePrefill(search);
    expect(prefill.mapsUrl).toBe('https://maps.app.goo.gl/abc123');
    expect(prefill.placeName).toBe('Quán ngon');
  });

  it('2. extracts the first Google Maps URL from text when url is absent', () => {
    const search =
      '?text=' + encodeURIComponent('Xem quán này https://maps.app.goo.gl/xyz nhé');
    const prefill = resolveSharePrefill(search);
    expect(prefill.mapsUrl).toBe('https://maps.app.goo.gl/xyz');
  });

  it('3. uses title as placeName when no url anywhere', () => {
    const prefill = resolveSharePrefill('?title=' + encodeURIComponent('Quán bà Ba'));
    expect(prefill.placeName).toBe('Quán bà Ba');
    expect(prefill.mapsUrl).toBeUndefined();
  });

  it('returns empty prefill without params', () => {
    expect(resolveSharePrefill('')).toEqual({});
  });
});

describe('/add page share handling', () => {
  it('fills the form and removes query params', async () => {
    const replaceState = vi.spyOn(window.history, 'replaceState');
    render(
      <MemoryRouter
        initialEntries={[
          '/add?url=' +
            encodeURIComponent('https://www.google.com/maps/place/Ph%E1%BB%9F+10/@21.0,105.8,17z'),
        ]}
      >
        <App />
      </MemoryRouter>
    );

    const nameInput = await screen.findByLabelText(/Tên quán/);
    expect(nameInput).toHaveValue('Phở 10');
    expect(screen.getByLabelText(/Link Google Maps/)).toHaveValue(
      'https://www.google.com/maps/place/Ph%E1%BB%9F+10/@21.0,105.8,17z'
    );
    expect(replaceState).toHaveBeenCalledWith(null, '', '/add');
    replaceState.mockRestore();
  });

  it('skips the "where did this come from" step, because the share answered it', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          '/add?url=' +
            encodeURIComponent('https://www.google.com/maps/place/Ph%E1%BB%9F+10/@21.0,105.8,17z'),
        ]}
      >
        <App />
      </MemoryRouter>
    );

    // The link is already in hand; asking how the user got it would be a tap
    // spent on a question they have just answered.
    await screen.findByLabelText(/Link Google Maps/);
    expect(screen.queryByRole('button', { name: /Nhập tay/ })).not.toBeInTheDocument();
  });

  it('asks how the place was found when opened with no share data', async () => {
    render(
      <MemoryRouter initialEntries={['/add']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole('button', { name: /Lấy vị trí hiện tại/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Dán link Google Maps/ })).toBeInTheDocument();
    // The name field belongs to the next step, not this one.
    expect(screen.queryByLabelText(/Tên quán/)).not.toBeInTheDocument();
  });
});
