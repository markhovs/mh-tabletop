import { describe, expect, it } from 'vitest';

import { deployWatch } from './deploys';

describe('the deploy a page was made for', () => {
  it('is the first one it reaches; another one after it is new', () => {
    const deploys = deployWatch();
    expect(deploys.isNew('a')).toBe(false);
    expect(deploys.isNew('a')).toBe(false);
    expect(deploys.isNew('b')).toBe(true);
    // The one it was made for is never new, whatever came between.
    expect(deploys.isNew('a')).toBe(false);
  });
});
