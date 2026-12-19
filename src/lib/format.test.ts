import { describe, expect, it } from 'vitest';
import { formatAmount, formatVnd, longDate, parseAmount, shortDate } from './format';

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
