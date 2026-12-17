import { describe, expect, it } from 'vitest';

import { fontPreloads } from './font-preloads';

const built = [
  'assets/index-x.js',
  'assets/fraunces-latin-ext-wght-normal-B.woff2',
  'assets/fraunces-latin-wght-normal-A.woff2',
  'assets/inter-cyrillic-wght-normal-D.woff2',
  'assets/inter-latin-wght-normal-C.woff2',
];

describe('fontPreloads', () => {
  it('preloads the two fonts every page uses, and no others', () => {
    expect(fontPreloads(built).map((tag) => tag.attrs)).toEqual([
      {
        rel: 'preload',
        as: 'font',
        type: 'font/woff2',
        crossorigin: true,
        href: '/assets/fraunces-latin-wght-normal-A.woff2',
      },
      {
        rel: 'preload',
        as: 'font',
        type: 'font/woff2',
        crossorigin: true,
        href: '/assets/inter-latin-wght-normal-C.woff2',
      },
    ]);
  });

  it('stops the build when a font is missing, rather than quietly losing it', () => {
    expect(() => fontPreloads(['assets/index-x.js'])).toThrow('fraunces-latin');
  });
});
