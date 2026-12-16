import { describe, expect, it } from 'vitest';
import { keepFrame, type CachedFrame } from '@/lib/frame-cache';

const visit = (urls: string[], limit: number) =>
  urls.reduce<CachedFrame<true>[]>((frames, url) => keepFrame(frames, url, true, limit), []).map((f) => f.url);

describe('keepFrame', () => {
  it('keeps the order when a page is opened again', () => {
    expect(visit(['a', 'b', 'c', 'a'], 3)).toEqual(['a', 'b', 'c']);
  });

  it('drops the least recently used page, never the current one', () => {
    expect(visit(['a', 'b', 'c', 'a', 'd'], 3)).toEqual(['a', 'c', 'd']);
    expect(visit(['a', 'b'], 1)).toEqual(['b']);
  });
});
