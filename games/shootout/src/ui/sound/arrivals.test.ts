import { expect, it } from 'vitest';

import { events } from '../../content/events';
import type { EventId } from '../../types';
import { ARRIVALS, arrivalOf } from './arrivals';

const ids = Object.keys(events) as EventId[];

it('every event is nailed up, but for those with a sound of their own', () => {
  const own = ids.filter((id) => arrivalOf(id) !== ARRIVALS.nailed);
  expect(own.sort()).toEqual(
    [
      'back-from-grave',
      'fresh-horses',
      'gang',
      'ghost-town',
      'handcuffs',
      'judge',
      'preacher',
      'sermon',
      'train',
      'twelve',
      'who-flinches',
    ].sort(),
  );
});

it('no sound is made for nothing', () => {
  expect(new Set(ids.map(arrivalOf))).toEqual(new Set(Object.values(ARRIVALS)));
});
