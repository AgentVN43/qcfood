import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCurrentPosition } from './useCurrentPosition';

/** The shape `getCurrentPosition` hands to its error callback. */
const geoError = (code: number) => ({
  code,
  message: '',
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3,
});

const getCurrentPosition = vi.fn();

beforeEach(() => {
  getCurrentPosition.mockReset();
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition },
    configurable: true,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useCurrentPosition', () => {
  it('starts idle', () => {
    const { result } = renderHook(() => useCurrentPosition());
    expect(result.current).toMatchObject({ coords: null, loading: false, error: null });
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('reports the fix and its accuracy', () => {
    getCurrentPosition.mockImplementation((ok: PositionCallback) =>
      ok({ coords: { latitude: 11.94, longitude: 108.43, accuracy: 12 } } as GeolocationPosition)
    );
    const { result } = renderHook(() => useCurrentPosition());

    act(() => result.current.request());

    expect(result.current.coords).toEqual({ lat: 11.94, lng: 108.43 });
    expect(result.current.accuracy).toBe(12);
    expect(result.current.loading).toBe(false);
  });

  it('asks for high accuracy, because a tower fix can be a block out', () => {
    getCurrentPosition.mockImplementation(() => undefined);
    const { result } = renderHook(() => useCurrentPosition());

    act(() => result.current.request());

    expect(getCurrentPosition.mock.calls[0]?.[2]).toMatchObject({ enableHighAccuracy: true });
    expect(result.current.loading).toBe(true);
  });

  it('tells a blocked user where to unblock, and offers the link instead', () => {
    getCurrentPosition.mockImplementation((_ok: PositionCallback, fail: PositionErrorCallback) =>
      fail(geoError(1) as GeolocationPositionError)
    );
    const { result } = renderHook(() => useCurrentPosition());

    act(() => result.current.request());

    expect(result.current.error).toMatch(/chặn quyền vị trí/);
    expect(result.current.error).toMatch(/Google Maps/);
    expect(result.current.coords).toBeNull();
  });

  it('separates no-signal from timeout', () => {
    getCurrentPosition.mockImplementation((_ok: PositionCallback, fail: PositionErrorCallback) =>
      fail(geoError(2) as GeolocationPositionError)
    );
    const unavailable = renderHook(() => useCurrentPosition());
    act(() => unavailable.result.current.request());
    expect(unavailable.result.current.error).toMatch(/Ra chỗ thoáng/);

    getCurrentPosition.mockImplementation((_ok: PositionCallback, fail: PositionErrorCallback) =>
      fail(geoError(3) as GeolocationPositionError)
    );
    const timeout = renderHook(() => useCurrentPosition());
    act(() => timeout.result.current.request());
    expect(timeout.result.current.error).toMatch(/lâu quá/);
  });

  it('names HTTPS as the problem when the page is not secure', () => {
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
    const { result } = renderHook(() => useCurrentPosition());

    act(() => result.current.request());

    expect(result.current.error).toMatch(/https/i);
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('says so plainly when the browser has no geolocation at all', () => {
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
    const { result } = renderHook(() => useCurrentPosition());

    act(() => result.current.request());

    expect(result.current.error).toMatch(/không lấy được vị trí/i);
  });

  it('clears state on reset, so a reopened sheet is not stale', () => {
    getCurrentPosition.mockImplementation((ok: PositionCallback) =>
      ok({ coords: { latitude: 1, longitude: 2, accuracy: 5 } } as GeolocationPosition)
    );
    const { result } = renderHook(() => useCurrentPosition());

    act(() => result.current.request());
    expect(result.current.coords).not.toBeNull();

    act(() => result.current.reset());
    expect(result.current).toMatchObject({ coords: null, accuracy: null, error: null });
  });
});
