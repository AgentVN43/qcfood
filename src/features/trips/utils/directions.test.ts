import { describe, expect, it } from 'vitest';
import { dayRouteUrl, directionsUrl, MAX_WAYPOINTS, routeLengthKm, openMapsUrl, placeUrl } from './directions';
import { distanceKm } from './geoCluster';

const A = { lat: 11.9404, lng: 108.4404 };
const B = { lat: 11.9421, lng: 108.4382 };
const C = { lat: 11.9456, lng: 108.4371 };

describe('directionsUrl', () => {
  it('builds a destination-only link', () => {
    const url = directionsUrl(A)!;
    expect(url).toContain('destination=11.9404%2C108.4404');
    expect(url).not.toContain('origin=');
  });

  it('includes an origin when one is given', () => {
    expect(directionsUrl(A, B)).toContain('origin=11.9421%2C108.4382');
  });

  it('refuses coordinates outside the globe', () => {
    expect(directionsUrl({ lat: 95, lng: 0 })).toBeNull();
    expect(directionsUrl({ lat: 0, lng: 200 })).toBeNull();
    expect(directionsUrl({ lat: Number.NaN, lng: 0 })).toBeNull();
  });

  it('ignores an invalid origin instead of dropping the link', () => {
    const url = directionsUrl(A, { lat: 999, lng: 0 })!;
    expect(url).toContain('destination=');
    expect(url).not.toContain('origin=');
  });
});

describe('dayRouteUrl', () => {
  it('has no link for an empty day', () => {
    expect(dayRouteUrl([])).toEqual({ url: null, droppedStops: 0 });
  });

  it('falls back to a single destination for one stop', () => {
    const { url } = dayRouteUrl([A]);
    expect(url).toContain('destination=11.9404%2C108.4404');
    expect(url).not.toContain('waypoints=');
  });

  it('uses the first and last stops as origin and destination', () => {
    const { url } = dayRouteUrl([A, B, C]);
    expect(url).toContain('origin=11.9404%2C108.4404');
    expect(url).toContain('destination=11.9456%2C108.4371');
    expect(url).toContain('waypoints=11.9421%2C108.4382');
  });

  it('skips stops with no coordinates', () => {
    const { url, droppedStops } = dayRouteUrl([A, null, undefined, C]);
    expect(url).toContain('origin=11.9404%2C108.4404');
    expect(url).toContain('destination=11.9456%2C108.4371');
    expect(url).not.toContain('waypoints=');
    expect(droppedStops).toBe(0);
  });

  it('reports how many stops Google cannot take', () => {
    const many = Array.from({ length: MAX_WAYPOINTS + 4 }, (_, i) => ({
      lat: 11.9 + i * 0.001,
      lng: 108.4,
    }));
    const { url, droppedStops } = dayRouteUrl(many);
    expect(droppedStops).toBe(2); // first and last are not waypoints
    expect(url!.split('%7C')).toHaveLength(MAX_WAYPOINTS);
  });
});

describe('routeLengthKm', () => {
  it('adds up the legs', () => {
    const total = routeLengthKm([A, B, C], distanceKm);
    expect(total).toBeCloseTo(distanceKm(A, B) + distanceKm(B, C), 9);
  });

  it('is zero when there is nothing to walk', () => {
    expect(routeLengthKm([A], distanceKm)).toBe(0);
    expect(routeLengthKm([null, undefined], distanceKm)).toBe(0);
  });
});


describe('placeUrl', () => {
  it('points at the place, not at navigation', () => {
    const url = placeUrl({ lat: 11.9434, lng: 108.4378 })!;
    expect(url).toContain('/maps/search/');
    expect(url).toContain('query=11.9434%2C108.4378');
  });

  it('refuses a point that is not a point', () => {
    expect(placeUrl({ lat: 999, lng: 0 })).toBeNull();
  });
});

describe('openMapsUrl', () => {
  it('never turns a script link into something to tap', () => {
    expect(openMapsUrl('javascript:alert(1)', null, null)).toBeNull();
  });

  const point = { lat: 11.9434, lng: 108.4378 };

  it('prefers the link saved on the place', () => {
    // That link carries the real listing; coordinates carry a dot.
    expect(openMapsUrl('https://maps.app.goo.gl/abc', 'https://other', point)).toBe(
      'https://maps.app.goo.gl/abc'
    );
  });

  it('falls back to the link pasted into the trip', () => {
    expect(openMapsUrl(null, 'https://maps.app.goo.gl/xyz', point)).toBe(
      'https://maps.app.goo.gl/xyz'
    );
  });

  it('falls back to coordinates when there is no link at all', () => {
    expect(openMapsUrl(null, null, point)).toContain('/maps/search/');
  });

  it('treats a blank link as no link', () => {
    expect(openMapsUrl('   ', null, point)).toContain('/maps/search/');
  });

  it('has nothing to open with neither a link nor a point', () => {
    expect(openMapsUrl(null, null, null)).toBeNull();
  });
});
