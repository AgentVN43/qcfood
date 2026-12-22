import { describe, expect, it } from 'vitest';
import {
  formatAmount,
  formatDateRange,
  formatVnd,
  longDate,
  parseAmount,
  shortDate,
} from './format';

describe('money formatting', () => {
  it('formats VND with separators and the symbol', () => {
    expect(formatVnd(1_250_000)).toBe('1.250.000 ₫');
    expect(formatAmount(1_250_000)).toBe('1.250.000');
    expect(formatVnd(0)).toBe('0 ₫');
  });

  it('reads any separator style the user types', () => {
    expect(parseAmount('1.250.000')).toBe(1_250_000);
    expect(parseAmount('1 250 000')).toBe(1_250_000);
    expect(parseAmount('1250000')).toBe(1_250_000);
  });

  it('treats an empty or non-numeric field as zero', () => {
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('abc')).toBe(0);
  });

  it('never returns a negative amount', () => {
    expect(parseAmount('-500')).toBe(500);
  });
});

describe('date formatting', () => {
  it('shortens and expands ISO dates', () => {
    expect(shortDate('2026-01-09')).toBe('09/01');
    expect(longDate('2026-01-09')).toBe('09/01/2026');
  });

  it('passes through anything that is not an ISO date', () => {
    expect(shortDate('hôm nay')).toBe('hôm nay');
  });
});

describe('formatDateRange', () => {
  it('shows one date when the trip is a single day', () => {
    expect(formatDateRange('2026-06-12', '2026-06-12')).toBe('12/06/2026');
  });

  it('shortens the start of a range', () => {
    expect(formatDateRange('2026-06-12', '2026-06-14')).toBe('12/06 – 14/06/2026');
  });

  it('spans months and years without inventing a timezone', () => {
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('30/12 – 02/01/2027');
  });
});
