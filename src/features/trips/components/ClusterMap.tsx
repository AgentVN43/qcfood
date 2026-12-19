import { useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap, Marker } from 'leaflet';
import { travelCategory } from '@/lib/travelCategories';

export interface MapPin {
  id: string;
  lat: number;
  lng: number;
  label: string;
  travelCategory: string;
  /** Day the stop belongs to; decides the pin's colour. */
  dayNumber?: number | null;
  /** Shown on the pin so a day's order is readable at a glance. */
  badge?: string;
}

export interface ClusterMapProps {
  pins: MapPin[];
  /** Drawn as a line in pin order, for a day's route. */
  drawRoute?: boolean;
  onSelect?: (id: string) => void;
}

/**
 * Pins are coloured by day, so one look says "everything blue is Monday".
 * Days past the palette wrap around; the badge still names the day.
 */
const DAY_COLOR = ['#0F766E', '#1D4ED8', '#B45309', '#9333EA', '#BE123C', '#047857'];

/** Fallback for a stop with no day yet, by travel group. */
const PIN_COLOR: Record<string, string> = {
  food: '#B91C1C',
  stay: '#1D4ED8',
  sightseeing: '#047857',
  activity: '#A16207',
  shopping: '#BE185D',
  other: '#4B5563',
};

/**
 * OpenStreetMap via Leaflet, loaded on demand: the library and its CSS are a
 * few hundred KB that most screens never need, so they are imported inside the
 * effect rather than at module scope.
 */
export function ClusterMap({ pins, drawRoute = false, onSelect }: ClusterMapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<LeafletMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      if (!container.current || pins.length === 0) return;
      try {
        const [{ default: L }] = await Promise.all([
          import('leaflet'),
          import('leaflet/dist/leaflet.css'),
        ]);
        if (cancelled || !container.current) return;

        if (!map.current) {
          map.current = L.map(container.current, {
            zoomControl: false,
            attributionControl: true,
            // The page scrolls on a phone; pinch-zoom and dragging the map still work.
            scrollWheelZoom: false,
          });
          L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap',
          }).addTo(map.current);
        }

        for (const marker of markers.current) marker.remove();
        markers.current = [];

        for (const [index, pin] of pins.entries()) {
          const color =
            pin.dayNumber != null && pin.dayNumber > 0
              ? DAY_COLOR[(pin.dayNumber - 1) % DAY_COLOR.length]!
              : (PIN_COLOR[travelCategory(pin.travelCategory).id] ?? PIN_COLOR['other']!);
          const badge = pin.badge ?? String(index + 1);
          const icon = L.divIcon({
            className: '',
            html: `<span style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:${color};color:#fff;font:600 12px/1 system-ui;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)">${badge}</span>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13],
          });
          const marker = L.marker([pin.lat, pin.lng], { icon, title: pin.label })
            .addTo(map.current)
            // Leaflet escapes nothing, so bind text rather than HTML.
            .bindPopup(document.createTextNode(pin.label).textContent ?? '');
          if (onSelect) marker.on('click', () => onSelect(pin.id));
          markers.current.push(marker);
        }

        if (drawRoute && pins.length > 1) {
          L.polyline(
            pins.map((p) => [p.lat, p.lng] as [number, number]),
            { color: '#0F766E', weight: 3, opacity: 0.7, dashArray: '6 6' }
          ).addTo(map.current);
        }

        const bounds = L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number]));
        map.current.fitBounds(bounds, { padding: [32, 32], maxZoom: 15 });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pins, drawRoute, onSelect]);

  // Tear the map down only when the component really goes away: re-running the
  // effect above reuses the instance.
  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
      markers.current = [];
    },
    []
  );

  if (pins.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border-strong bg-surface-subtle px-3.5 py-6 text-center text-sm text-muted-foreground">
        Chưa điểm nào có toạ độ — dán link Google Maps để hiện lên bản đồ.
      </p>
    );
  }

  if (failed) {
    return (
      <p className="rounded-2xl border border-border bg-surface px-3.5 py-6 text-center text-sm text-muted-foreground">
        Không tải được bản đồ. Kiểm tra kết nối rồi thử lại.
      </p>
    );
  }

  return (
    <div
      ref={container}
      role="img"
      aria-label={`Bản đồ ${pins.length} điểm: ${pins.map((p) => p.label).join(', ')}`}
      className="h-64 w-full overflow-hidden rounded-2xl border border-border/70 bg-surface-subtle"
    />
  );
}
