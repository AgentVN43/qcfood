import { describe, expect, it } from 'vitest';
import { formatTripLength } from './DateRangePicker';

describe('formatTripLength', () => {
  it('counts a multi-day trip as days and nights', () => {
    expect(formatTripLength('2026-01-10', '2026-01-12')).toBe('3 ngày 2 đêm');
  });

  it('calls a same-day trip one day with no night', () => {
    expect(formatTripLength('2026-01-10', '2026-01-10')).toBe('1 ngày');
  });

  it('spans month and year boundaries', () => {
    expect(formatTripLength('2025-12-30', '2026-01-02')).toBe('4 ngày 3 đêm');
  });

  it('returns nothing until both ends are picked', () => {
    expect(formatTripLength('2026-01-10', null)).toBe('');
    expect(formatTripLength(null, null)).toBe('');
  });

  it('returns nothing when the range is inverted', () => {
    expect(formatTripLength('2026-01-12', '2026-01-10')).toBe('');
  });
});
