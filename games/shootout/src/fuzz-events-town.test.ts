import { describe, expect, it } from 'vitest';

import { eventsOf, fuzzEvent } from './fuzzing';

describe('random games with an event round after round', () => {
  it.each(eventsOf('town'))(
    'with %s lose no card, finish, and replay exactly',
    (event) => {
      expect(() => fuzzEvent(event)).not.toThrow();
    },
  );
});
