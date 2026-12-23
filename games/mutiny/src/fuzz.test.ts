import { createRng } from '@mh-tabletop/platform';
import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { mutiny } from './rules';
import { isIn } from './state';

it.each([2, 3, 4, 5, 6])(
  'plays and replays three hundred random games with %i players',
  (players) => {
    expect(() =>
      fuzzGame(mutiny, { games: 300, players, seed: `mutiny-${players}` }),
    ).not.toThrow();
  },
);

it('plays and replays three hundred games of two who choose', () => {
  const options = { pick: true };
  expect(() =>
    fuzzGame(mutiny, { games: 300, players: 2, seed: 'mutiny-pick', options }),
  ).not.toThrow();
});

it('never asks someone who is out, nor takes time from those still asked', () => {
  const players = ['a', 'b', 'c', 'd'];
  for (let game = 0; game < 300; game++) {
    const rng = createRng(`asked-${game}`);
    let state = mutiny.create(players, `asked-${game}`, {});
    while (mutiny.result(state) === null) {
      const active = mutiny.activePlayers(state);
      expect(active.filter((id) => !isIn(state, id))).toEqual([]);
      const [player = ''] = rng.shuffle(active);
      const [intent] = rng.shuffle(mutiny.legalIntents(state, player));
      if (intent === undefined) throw new Error('whoever is asked can answer');
      const next = mutiny.apply(state, player, intent);
      if (!next.ok) throw new Error(next.error.message);
      if (mutiny.turnKey(next.state) === mutiny.turnKey(state))
        expect(mutiny.stepSeconds?.(next.state, 60)).toBeGreaterThanOrEqual(
          mutiny.stepSeconds?.(state, 60) ?? 0,
        );
      state = next.state;
    }
  }
});
