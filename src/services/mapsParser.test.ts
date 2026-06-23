import { describe, expect, it } from 'vitest';
import {
  extractCoordinates,
  extractFirstUrl,
  isGoogleMapsUrl,
  parseGoogleMapsUrl,
} from './mapsParser';

describe('parseGoogleMapsUrl', () => {
  it('parses /place/{name}/@{lat},{lng} URLs', () => {
    const result = parseGoogleMapsUrl(
      'https://www.google.com/maps/place/Bún+Chả+Hàng+Mành/@21.0301,105.8479,17z'
    );
    expect(result.placeName).toBe('Bún Chả Hàng Mành');
    expect(result.coordinates).toEqual({ lat: 21.0301, lng: 105.8479 });
    expect(result.normalizedUrl).toContain('google.com/maps/place');
  });

  it('parses negative coordinates', () => {
    const result = parseGoogleMapsUrl(
      'https://www.google.com/maps/place/Somewhere/@-33.8688,-151.2093,15z'
    );
    expect(result.coordinates).toEqual({ lat: -33.8688, lng: -151.2093 });
  });

  it('decodes percent-encoded place names', () => {
    const result = parseGoogleMapsUrl(
      'https://www.google.com/maps/place/Ph%E1%BB%9F+B%C3%B2/@10.77,106.69,16z'
    );
    expect(result.placeName).toBe('Phở Bò');
  });

  it('extracts place id from !1s segment', () => {
    const result = parseGoogleMapsUrl(
      'https://www.google.com/maps/place/Test/@10.7,106.6,17z/data=!3m1!4b1!4m6!3m5!1s0x317528famous:0xabc!8m2'
    );
    expect(result.placeId).toBe('0x317528famous:0xabc');
  });

  it('parses name + coordinates from a /sorry captcha interstitial (nested, encoded)', () => {
    const resolved =
      'https://www.google.com/sorry/index?continue=https://www.google.com/maps/place/Chung%2BC%25C6%25B0%2BEhome%2B2/%4010.8109495,106.7835275,17z/data%3D!3m1!4b1!4m6!3m5!1s0x317526ec3ab3e2b1:0xa4db248f2740c1c2!8m2!3d10.8109442!4d106.7861024!16s%252Fg%252F11df7jx105%3Fentry%3Dtts&q=EgSsRaY8';
    const result = parseGoogleMapsUrl(resolved);
    expect(result.placeName).toBe('Chung Cư Ehome 2');
    expect(result.coordinates).toEqual({ lat: 10.8109442, lng: 106.7861024 });
  });

  it('preserves short URLs without resolving and returns other fields null', () => {
    const result = parseGoogleMapsUrl('https://maps.app.goo.gl/AbCdEf123');
    expect(result.normalizedUrl).toBe('https://maps.app.goo.gl/AbCdEf123');
    expect(result.placeName).toBeNull();
    expect(result.coordinates).toBeNull();
    expect(result.placeId).toBeNull();
  });

  it('returns all null for invalid input', () => {
    expect(parseGoogleMapsUrl('not a url at all !!!')).toEqual({
      placeName: null,
      coordinates: null,
      placeId: null,
      normalizedUrl: null,
    });
  });

  it('returns all null for non-Google URLs', () => {
    const result = parseGoogleMapsUrl('https://example.com/maps/place/Fake/@1,2');
    expect(result.normalizedUrl).toBeNull();
  });

  it('returns all null for empty input', () => {
    expect(parseGoogleMapsUrl('')).toEqual({
      placeName: null,
      coordinates: null,
      placeId: null,
      normalizedUrl: null,
    });
  });
});

describe('extractCoordinates', () => {
  it('pulls coordinates from a /sorry interstitial with a nested, encoded maps URL', () => {
    const resolved =
      'https://www.google.com/sorry/index?continue=https://www.google.com/maps/place/Chung%2BC%25C6%25B0%2BEhome%2B2/%4010.8109495,106.7835275,17z/data%3D!3m1!4b1!4m6!3m5!1s0x317526ec3ab3e2b1:0xa4db248f2740c1c2!8m2!3d10.8109442!4d106.7861024!16s%252Fg%252F11df7jx105%3Fentry%3Dtts&q=EgSsRaY8';
    expect(extractCoordinates(resolved)).toEqual({ lat: 10.8109442, lng: 106.7861024 });
  });

  it('prefers the place pin (!3d/!4d) over the viewport center (@)', () => {
    expect(
      extractCoordinates(
        'https://www.google.com/maps/place/X/@10.81,106.78,17z/data=!3d10.8109442!4d106.7861024'
      )
    ).toEqual({ lat: 10.8109442, lng: 106.7861024 });
  });

  it('falls back to @lat,lng when no pin is present', () => {
    expect(
      extractCoordinates('https://www.google.com/maps/place/X/@21.0301,105.8479,17z')
    ).toEqual({ lat: 21.0301, lng: 105.8479 });
  });

  it('returns null when there are no coordinates', () => {
    expect(extractCoordinates('https://maps.app.goo.gl/AbCdEf123')).toBeNull();
  });
});

describe('isGoogleMapsUrl', () => {
  it('accepts long and short Google Maps URLs', () => {
    expect(isGoogleMapsUrl('https://www.google.com/maps/place/X/@1,2,3z')).toBe(true);
    expect(isGoogleMapsUrl('https://maps.app.goo.gl/xyz')).toBe(true);
  });
  it('rejects other URLs', () => {
    expect(isGoogleMapsUrl('https://facebook.com/page')).toBe(false);
  });
});

describe('extractFirstUrl', () => {
  it('finds the first URL inside shared text', () => {
    expect(
      extractFirstUrl('Quán ngon lắm https://maps.app.goo.gl/abc xem thử https://b.com')
    ).toBe('https://maps.app.goo.gl/abc');
  });
  it('returns null when there is no URL', () => {
    expect(extractFirstUrl('chỉ là chữ thôi')).toBeNull();
  });
});
