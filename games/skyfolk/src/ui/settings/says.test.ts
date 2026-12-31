import { describe, expect, it } from 'vitest';

import { MAP_WORDS } from '../../content/settings';
import { type Chart, chartOf, mapFor } from '../../maps';
import { says } from './says';

describe('what everyone reads about the settings', () => {
  it('names the island alone, and how it is laid', () => {
    expect(says({}, 3)).toEqual([
      ['Expansions', 'None'],
      ['Layout', 'Shuffled'],
      ['Points to win', '10'],
    ]);
    expect(says({ board: 'first' }, 3)).toContainEqual(['Layout', 'First flight']);
  });

  it('names the map with Skyfarers', () => {
    expect(says({ map: 'fog', board: 'first' }, 4)).toEqual([
      ['Expansions', 'Skyfarers'],
      ['Map', 'Cloud islands'],
      ['Layout', 'As drawn'],
      ['Points to win', '12'],
    ]);
  });

  it('says how the map is really laid', () => {
    // It is different every time, whatever was chosen for another map.
    expect(says({ map: 'world', board: 'first' }, 4)).toContainEqual([
      'Layout',
      'Shuffled',
    ]);
    // For six there is one way to lay this one, so nothing was chosen.
    expect(says({ map: 'islands', board: 'balanced' }, 6)).toEqual([
      ['Expansions', 'Skyfarers'],
      ['Map', 'Scattered isles'],
      ['Points to win', '13'],
    ]);
  });
});

it.each(Object.keys(MAP_WORDS) as Chart[])(
  'gives the points for new islands on %s as its plan has them',
  (chart) => {
    for (const players of [3, 4, 6]) {
      const { prize } = chartOf(mapFor(chart, players)).plan;
      const [, told] = /(\d) points?/.exec(MAP_WORDS[chart].text) ?? [];
      expect(Number(told ?? 0)).toBe(prize);
    }
  },
);
