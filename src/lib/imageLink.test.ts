import { describe, expect, it } from 'vitest';
import { readImageLink } from './imageLink';

describe('readImageLink', () => {
  it('keeps a web link and trims around it', () => {
    expect(readImageLink('  https://a.vn/quan.jpg?w=1 ')).toBe('https://a.vn/quan.jpg?w=1');
  });

  it('takes the picture out of a Google Images result', () => {
    const link = `https://www.google.com/imgres?imgurl=${encodeURIComponent('https://a.vn/x.png')}&h=1`;
    expect(readImageLink(link)).toBe('https://a.vn/x.png');
    expect(readImageLink('https://www.google.com/imgres?imgurl=javascript:alert(1)')).toBeNull();
  });

  it('refuses anything that is not a web link', () => {
    for (const text of ['', 'quan.jpg', 'data:image/png;base64,AA', 'javascript:alert(1)', 'blob:x']) {
      expect(readImageLink(text)).toBeNull();
    }
  });
});
