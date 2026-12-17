import type { ServerMessage } from '@mh-tabletop/platform';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type * as z from 'zod/mini';

import { chatMessage } from '../test/fixtures';
import { parseServerMessage, type zServerMessage } from './schemas';

describe('the server message schema', () => {
  it('describes exactly the protocol’s server messages', () => {
    // Checked by the type checker: the schema and the protocol cannot drift apart.
    expectTypeOf<z.infer<typeof zServerMessage>>().toEqualTypeOf<ServerMessage>();
  });

  it('reads a valid message and turns away anything else', () => {
    const chat = chatMessage();
    expect(parseServerMessage(chat)).toEqual(chat);
    expect(parseServerMessage({ ...chat, at: 'soon' })).toBeNull();
    expect(parseServerMessage('pong')).toBeNull();
  });
});
