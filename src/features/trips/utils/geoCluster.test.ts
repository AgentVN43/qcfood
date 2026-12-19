import { describe, expect, it } from 'vitest';
import { centroid, clusterByDistance, distanceKm, suggestDays } from './geoCluster';

// Three places around Hồ Xuân Hương (Đà Lạt centre) and two out at Trại Mát,
// roughly 6 km away.
const CENTRE = [
  { id: 'a', lat: 11.9404, lng: 108.4404 },
  { id: 'b', lat: 11.9421, lng: 108.4382 },
  { id: 'c', lat: 11.9456, lng: 108.4371 },
];
const FAR = [
  { id: 'd', lat: 11.9173, lng: 108.4979 },
  { id: 'e', lat: 11.9182, lng: 108.4991 },
];

describe('distanceKm', () => {
  it('is zero for the same point', () => {
    expect(distanceKm(CENTRE[0]!, CENTRE[0]!)).toBe(0);
  });

  it('measures a known separation', () => {
    // ~111 km per degree of latitude.
    const d = distanceKm({ lat: 11, lng: 108 }, { lat: 12, lng: 108 });
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112);
  });

  it('is symmetric', () => {
    expect(distanceKm(CENTRE[0]!, FAR[0]!)).toBeCloseTo(distanceKm(FAR[0]!, CENTRE[0]!), 9);
  });
});

describe('clusterByDistance', () => {
  it('keeps nearby places together and far ones apart', () => {
    const clusters = clusterByDistance([...CENTRE, ...FAR], 2);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]!.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(clusters[1]!.items.map((i) => i.id)).toEqual(['d', 'e']);
  });

  it('does not depend on the order of the input', () => {
    const forward = clusterByDistance([...CENTRE, ...FAR], 2).map((c) =>
      c.items.map((i) => i.id).sort()
    );
    const shuffled = clusterByDistance([FAR[1]!, CENTRE[2]!, FAR[0]!, CENTRE[0]!, CENTRE[1]!], 2)
      .map((c) => c.items.map((i) => i.id).sort())
      .sort((a, b) => a[0]!.localeCompare(b[0]!));
    expect(shuffled).toEqual(forward.sort((a, b) => a[0]!.localeCompare(b[0]!)));
  });

  it('joins groups through a chain of close hops', () => {
    // Each step is under the threshold even though the ends are far apart.
    const chain = [
      { id: '1', lat: 11.94, lng: 108.44 },
      { id: '2', lat: 11.955, lng: 108.44 },
      { id: '3', lat: 11.97, lng: 108.44 },
    ];
    expect(clusterByDistance(chain, 2)).toHaveLength(1);
    expect(clusterByDistance(chain, 1)).toHaveLength(3);
  });

  it('returns nothing for no points', () => {
    expect(clusterByDistance([], 2)).toEqual([]);
  });

  it('puts every point in exactly one cluster', () => {
    const all = [...CENTRE, ...FAR];
    const ids = clusterByDistance(all, 2).flatMap((c) => c.items.map((i) => i.id));
    expect(ids.sort()).toEqual(all.map((p) => p.id).sort());
  });
});

describe('centroid', () => {
  it('averages the coordinates', () => {
    expect(centroid([{ id: 'x', lat: 10, lng: 100 }, { id: 'y', lat: 12, lng: 104 }])).toEqual({
      lat: 11,
      lng: 102,
    });
  });

  it('is defined for an empty group', () => {
    expect(centroid([])).toEqual({ lat: 0, lng: 0 });
  });
});

describe('suggestDays', () => {
  it('gives every day a bucket even with nothing to place', () => {
    expect(suggestDays([], 3)).toEqual([
      { dayNumber: 1, items: [] },
      { dayNumber: 2, items: [] },
      { dayNumber: 3, items: [] },
    ]);
  });

  it('keeps a tight cluster on one day', () => {
    const days = suggestDays([...CENTRE, ...FAR], 2);
    const dayOf = (id: string) => days.find((d) => d.items.some((i) => i.id === id))!.dayNumber;
    expect(dayOf('a')).toBe(dayOf('b'));
    expect(dayOf('b')).toBe(dayOf('c'));
    expect(dayOf('d')).toBe(dayOf('e'));
    expect(dayOf('a')).not.toBe(dayOf('d'));
  });

  it('never loses or duplicates a place', () => {
    const all = [...CENTRE, ...FAR];
    const placed = suggestDays(all, 3).flatMap((d) => d.items.map((i) => i.id));
    expect(placed.sort()).toEqual(all.map((p) => p.id).sort());
  });

  it('splits a cluster that is bigger than one day can hold', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({
      id: `p${i}`,
      lat: 11.94 + i * 0.001,
      lng: 108.44,
    }));
    const days = suggestDays(many, 3, { maxPerDay: 2 });
    expect(days.every((d) => d.items.length <= 2)).toBe(true);
    expect(days.flatMap((d) => d.items)).toHaveLength(6);
  });

  it('treats a zero or negative day count as one day', () => {
    expect(suggestDays(CENTRE, 0)).toHaveLength(1);
    expect(suggestDays(CENTRE, -5)[0]!.items).toHaveLength(3);
  });
});
