import { expect, it } from 'vitest';

import { PROTOCOL_VERSION } from './index';

it('speaks protocol version 2', () => {
  expect(PROTOCOL_VERSION).toBe(2);
});
