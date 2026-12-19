import { describe, expect, it } from 'vitest';
import { itineraryToText } from './itineraryText';
import type { SharedStop } from '../services/shareService';

const stop = (over: Partial<SharedStop>): SharedStop => ({
  dayNumber: 1,
  timeSlot: 'morning',
  category: 'food',
  name: 'Bánh căn Nhà Chung',
  note: '',
  lat: null,
  lng: null,
  mapsUrl: null,
  ...over,
});

describe('itineraryToText', () => {
  it('groups stops by day in order, with the slot in front', () => {
    const text = itineraryToText({
      name: 'Đà Lạt 2 ngày',
      startDate: '2026-01-09',
      endDate: '2026-01-10',
      stops: [
        stop({ dayNumber: 2, timeSlot: 'evening', name: 'Lẩu gà lá é' }),
        stop({ dayNumber: 1, timeSlot: 'morning', name: 'Bánh căn' }),
      ],
    });
    expect(text.indexOf('NGÀY 1')).toBeLessThan(text.indexOf('NGÀY 2'));
    expect(text).toContain('- Sáng: Bánh căn');
    expect(text).toContain('- Tối: Lẩu gà lá é');
  });

  it('labels each day with its real date', () => {
    const text = itineraryToText({
      name: 'T',
      startDate: '2026-01-30',
      endDate: '2026-02-01',
      stops: [stop({ dayNumber: 3 })],
    });
    // Day 3 from 30/01 crosses into February.
    expect(text).toContain('NGÀY 3 (01/02)');
  });

  it('prefers the original Maps link and falls back to coordinates', () => {
    const text = itineraryToText({
      name: 'T',
      startDate: '2026-01-09',
      endDate: '2026-01-09',
      stops: [
        stop({ name: 'A', mapsUrl: 'https://maps.app.goo.gl/x' }),
        stop({ name: 'B', lat: 11.94, lng: 108.44 }),
      ],
    });
    expect(text).toContain('https://maps.app.goo.gl/x');
    expect(text).toContain('query=11.94,108.44');
  });

  it('keeps unscheduled stops in their own section', () => {
    const text = itineraryToText({
      name: 'T',
      startDate: '2026-01-09',
      endDate: '2026-01-09',
      stops: [stop({ dayNumber: null, timeSlot: null, name: 'Chưa biết' })],
    });
    expect(text).toContain('CHƯA XẾP NGÀY');
    expect(text).toContain('- Chưa biết');
    expect(text).not.toContain('NGÀY 1');
  });

  it('adds the share link last when there is one', () => {
    const text = itineraryToText({
      name: 'T',
      startDate: '2026-01-09',
      endDate: '2026-01-09',
      stops: [stop({})],
      shareLink: 'https://app.example/t/abc',
    });
    expect(text.trimEnd().endsWith('Xem lịch trình: https://app.example/t/abc')).toBe(true);
  });

  it('survives an empty trip and a broken date', () => {
    expect(itineraryToText({ name: '', startDate: '', endDate: '', stops: [] })).toBe('Chuyến đi');
    const text = itineraryToText({
      name: 'T',
      startDate: 'hôm nào đó',
      endDate: '2026-01-09',
      stops: [stop({ dayNumber: 1 })],
    });
    expect(text).toContain('NGÀY 1');
  });

  it('writes no markdown, so chat apps show it as typed', () => {
    const text = itineraryToText({
      name: 'T',
      startDate: '2026-01-09',
      endDate: '2026-01-09',
      stops: [stop({ note: 'đặt bàn 18h' })],
    });
    expect(text).not.toMatch(/[*_#`]/);
    expect(text).toContain('(đặt bàn 18h)');
  });
});
