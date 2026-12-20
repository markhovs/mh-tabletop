import { expect, it } from 'vitest';

import { shootout } from '../rules';
import { table } from '../testing';
import { stillIn } from './still-in';

it('counts the roles still in the game, from what everyone can know', () => {
  const s = table({
    ana: {},
    ben: { role: 'outlaw', out: true },
    cy: { role: 'outlaw' },
    dana: { role: 'renegade' },
    eve: { role: 'deputy' },
  });
  const expected = 'Sheriff, Deputy, Outlaw, Renegade';
  expect(stillIn(shootout.viewFor(s, null))).toBe(expected);
  // Nobody learns more from it by what they know themselves.
  expect(stillIn(shootout.viewFor(s, 'cy'))).toBe(expected);
});

it('says how many there are of a role', () => {
  const seven = shootout.create(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 'roles', {});
  expect(stillIn(shootout.viewFor(seven, 'a'))).toBe(
    'Sheriff, 2\u00a0×\u00a0Deputy, 3\u00a0×\u00a0Outlaw, Renegade',
  );
});
