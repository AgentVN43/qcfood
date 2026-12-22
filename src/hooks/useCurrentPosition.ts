import { useCallback, useState } from 'react';
import type { Coords } from '@/lib/nearby';

export interface PositionState {
  coords: Coords | null;
  /** Reported accuracy radius in metres, so the UI can be honest about it. */
  accuracy: number | null;
  loading: boolean;
  error: string | null;
}

const IDLE: PositionState = { coords: null, accuracy: null, loading: false, error: null };

/**
 * Geolocation needs a secure context. Vercel serves HTTPS and localhost counts
 * as secure, so this only bites on a plain-HTTP preview over the LAN — which is
 * exactly how someone would test "lấy vị trí" from a phone, hence its own message.
 */
function unsupportedReason(): string | null {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return 'Thiết bị hoặc trình duyệt này không lấy được vị trí.';
  }
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'Trình duyệt chỉ cho lấy vị trí trên HTTPS. Hãy mở bằng địa chỉ https.';
  }
  return null;
}

/** Each failure gets its own sentence: only one of them is the user's to fix. */
function messageFor(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Bạn đã chặn quyền vị trí. Mở cài đặt trang trong trình duyệt để bật lại, hoặc dán link Google Maps.';
    case error.POSITION_UNAVAILABLE:
      return 'Không bắt được tín hiệu vị trí. Ra chỗ thoáng rồi thử lại, hoặc dán link Google Maps.';
    case error.TIMEOUT:
      return 'Lấy vị trí lâu quá. Thử lại giúp mình nhé.';
    default:
      return 'Không lấy được vị trí. Bạn có thể dán link Google Maps thay thế.';
  }
}

/**
 * One-shot "where am I" for the walk-in case: someone standing in front of a
 * place they just found, who has no Maps link and should not have to go get one.
 *
 * Deliberately one-shot rather than `watchPosition`: we want the spot the phone
 * is standing on, not a live track, and a watch left running drains the battery
 * for no gain.
 */
export function useCurrentPosition() {
  const [state, setState] = useState<PositionState>(IDLE);

  const request = useCallback(() => {
    const unsupported = unsupportedReason();
    if (unsupported) {
      setState({ ...IDLE, error: unsupported });
      return;
    }
    setState({ ...IDLE, loading: true });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setState({
          coords: { lat: position.coords.latitude, lng: position.coords.longitude },
          accuracy: position.coords.accuracy,
          loading: false,
          error: null,
        });
      },
      (error) => {
        setState({ ...IDLE, error: messageFor(error) });
      },
      {
        // The venue, not the neighbourhood: a cell-tower fix can be a block out,
        // which is the difference between matching a duplicate and missing it.
        enableHighAccuracy: true,
        timeout: 15_000,
        // A fix from half a minute ago is still the same restaurant.
        maximumAge: 30_000,
      }
    );
  }, []);

  const reset = useCallback(() => setState(IDLE), []);

  return { ...state, request, reset };
}
