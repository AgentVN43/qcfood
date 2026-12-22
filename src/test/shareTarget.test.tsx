import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

    // The link is already in hand, so step one opens on the Maps field with the
    // name right there — no screen in between asking where it came from.
    await screen.findByLabelText(/Link Google Maps/);
    expect(screen.getByLabelText(/Tên quán/)).toBeInTheDocument();
    // The shared link's coordinates are read too, or the place has no spot on a map.
    expect(await screen.findByText(/21\.00000, 105\.80000/)).toBeInTheDocument();
  });

  it('opens on step one with the name field, not on a screen that only routes', async () => {
    render(
      <MemoryRouter initialEntries={['/add']}>
        <App />
      </MemoryRouter>
    );

    // Everything that identifies the place is on one screen: how to fill it in
    // is a switch, not a step of its own.
    expect(await screen.findByLabelText(/Tên quán/)).toBeInTheDocument();
    const switcher = screen.getByRole('group', { name: /Cách nhập thông tin quán/ });
    expect(within(switcher).getByRole('button', { name: /Lấy vị trí/ })).toBeInTheDocument();
    expect(within(switcher).getByRole('button', { name: /Dán link/ })).toBeInTheDocument();
    // Phân loại and điểm đến sit here too, so step two is only about the food.
    expect(screen.getByLabelText(/Điểm đến/)).toBeInTheDocument();
  });

  it('keeps the dish step behind step one, so a new place is never one long scroll', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/add']}>
        <App />
      </MemoryRouter>
    );

    await user.type(await screen.findByLabelText(/Tên quán/), 'Bánh căn Nhà Chung');
    expect(screen.queryByText(/Phù hợp cho bữa/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(await screen.findByText(/Phù hợp cho bữa/)).toBeInTheDocument();
  });
});
