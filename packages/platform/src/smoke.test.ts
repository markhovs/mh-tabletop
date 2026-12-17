import { expect, it } from 'vitest';

import { PROTOCOL_VERSION } from './index';

it('speaks protocol version 3', () => {
  expect(PROTOCOL_VERSION).toBe(3);
});
