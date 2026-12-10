import { describe, expect, it } from 'vitest';
import { checkFrameHeaders } from '@/lib/frame';

const origin = 'http://127.0.0.1:4600';
const check = (xFrameOptions: string | null, csp: string | null) => checkFrameHeaders({ xFrameOptions, csp }, origin);

describe('frame check', () => {
  it('allows sites without headers', () => expect(check(null, null).allowed).toBe(true));
  it('blocks X-Frame-Options DENY and SAMEORIGIN', () => {
    expect(check('DENY', null).allowed).toBe(false);
    expect(check('sameorigin', null).allowed).toBe(false);
  });
  it('blocks frame-ancestors none and self', () => {
    expect(check(null, "default-src 'self'; frame-ancestors 'none'").allowed).toBe(false);
    expect(check(null, "frame-ancestors 'self' https://example.com").allowed).toBe(false);
  });
  it('allows frame-ancestors * and our origin, which override X-Frame-Options', () => {
    expect(check('DENY', 'frame-ancestors *').allowed).toBe(true);
    expect(check(null, 'frame-ancestors http://127.0.0.1:4600').allowed).toBe(true);
  });
  it('ignores CSP without frame-ancestors', () => {
    expect(check(null, "default-src 'self'").allowed).toBe(true);
  });
});
