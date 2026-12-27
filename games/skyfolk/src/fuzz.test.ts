import { createRng } from '@mh-tabletop/platform';
import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { boxFor, TO_WIN } from './content';
import { bridgesOf, homesOf } from './island';
import { cornerOf } from './land';
import { landOf } from './maps';
import { skyfolk } from './rules';
import { pointsOf } from './state';

it.each([
  { players: 3, board: 'free' },
  { players: 4, board: 'balanced' },
  { players: 3, board: 'first' },
  { players: 4, board: 'first' },
])('plays and replays random games: $players players, $board', ({ players, board }) => {
  expect(() =>
    fuzzGame(skyfolk, {
      games: 40,
      players,
      seed: `skyfolk-${players}`,
      options: { board },
    }),
  ).not.toThrow();
});

it('never makes, loses or misplaces a thing in whole games', () => {
  for (let game = 0; game < 8; game++) {
    const rng = createRng(`whole-${game}`);
    const players = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].slice(0, 3 + (game % 4));
    const { supply, deck } = boxFor(players.length);
    let s = skyfolk.create(players, `whole-${game}`, {});
    let played = 0;
    while (skyfolk.result(s) === null) {
      const player = skyfolk.activePlayers(s)[0] ?? '';
      const legal = skyfolk.legalIntents(s, player);
      const intent = legal[rng.int(legal.length)];
      if (intent === undefined) throw new Error(`${player} can do nothing`);
      const next = skyfolk.apply(s, player, intent);
      if (!next.ok) throw new Error(next.error.message);
      s = next.state;
      if (intent.type === 'play') played++;

      const hands = Object.values(s.hands);
      expect(hands.flat().every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
      for (let good = 0; good < 5; good++)
        expect(hands.reduce((sum, h) => sum + (h[good] ?? 0), 0)).toBeLessThanOrEqual(
          supply,
        );
      const held = Object.values(s.cards).flat().length;
      expect(s.deck.length + held + played).toBe(deck.length);
      for (const p of players) {
        expect(bridgesOf(s, p).length).toBeLessThanOrEqual(15);
        expect(homesOf(s, p, false).length).toBeLessThanOrEqual(5);
        expect(homesOf(s, p, true).length).toBeLessThanOrEqual(4);
      }
      for (const at of Object.keys(s.homes).map(Number))
        expect(
          cornerOf(landOf(s.board), at).next.some((n) => s.homes[n] !== undefined),
        ).toBe(false);
    }
    expect(pointsOf(s, s.turn)).toBeGreaterThanOrEqual(TO_WIN);
    // Whoever else has as many must wait for their own turn, which never came.
    expect(skyfolk.result(s)).toEqual({ winners: [s.turn] });
  }
});
