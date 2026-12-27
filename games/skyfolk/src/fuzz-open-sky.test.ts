import { createRng } from '@mh-tabletop/platform';
import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { boxFor } from './content';
import { airshipsOf, bridgesOf } from './island';
import { chartOf, isGround, landOf } from './maps';
import { skyfolk } from './rules';
import { goalOf, pointsOf } from './state';

const TABLES = [
  { players: 3, map: 'shores' },
  { players: 4, map: 'fog' },
  { players: 6, map: 'shores' },
  { players: 3, map: 'islands' },
  { players: 5, map: 'fog' },
  { players: 4, map: 'desert' },
  { players: 4, map: 'world' },
  { players: 6, map: 'world' },
];

it.each(TABLES)('plays and replays random games on $map: $players players', (table) => {
  const { players, map } = table;
  // By chance alone some games go on for very long; with this seed none does.
  expect(() =>
    fuzzGame(skyfolk, {
      games: 2,
      players,
      seed: `sky-${map}-${players}`,
      options: { map },
    }),
  ).not.toThrow();
});

it.each(TABLES)('never loses or misplaces a thing on $map: $players players', (table) => {
  const { players: count, map } = table;
  const players = Array.from({ length: count }, (_, i) => `p${i + 1}`);
  const rng = createRng(`whole-${map}`);
  let s = skyfolk.create(players, 'whole', { map });
  const clouded = chartOf(s.board.map ?? 'fog-4').places.filter(
    (place) => place === '?',
  ).length;
  while (skyfolk.result(s) === null) {
    const player = skyfolk.activePlayers(s)[0] ?? '';
    const legal = skyfolk.legalIntents(s, player);
    // Trades with others would only make the games longer.
    const some = legal.filter(({ type }) => type !== 'offer' && type !== 'sail');
    const sails = legal.filter(({ type }) => type === 'sail');
    const from = sails.length > 0 && rng.int(6) === 0 ? sails : some;
    const intent = from[rng.int(from.length)];
    if (intent === undefined) throw new Error(`${player} can do nothing: ${s.step.kind}`);
    const next = skyfolk.apply(s, player, intent);
    if (!next.ok) throw new Error(`${intent.type}: ${next.error.message}`);
    s = next.state;

    const land = landOf(s.board);
    const { gardens } = s.board;
    for (let good = 0; good < 5; good++) {
      const held = Object.values(s.hands).reduce((sum, h) => sum + (h[good] ?? 0), 0);
      expect(held).toBeLessThanOrEqual(boxFor(count).supply);
    }
    for (const p of players) {
      const [bridges, airships] = [bridgesOf(s, p), airshipsOf(s, p)];
      expect(Math.max(bridges.length, airships.length)).toBeLessThanOrEqual(15);
      expect(bridges.filter((edge) => airships.includes(edge))).toEqual([]);
      for (const edge of airships) {
        const { hexes = [] } = land.edges[edge] ?? {};
        const sky = hexes.some((hex) =>
          ['sky', 'edge'].includes(gardens[hex]?.kind ?? ''),
        );
        expect(sky || hexes.length === 1).toBe(true);
      }
      for (const edge of bridges)
        expect(land.edges[edge]?.hexes.some((hex) => isGround(s.board, hex))).toBe(true);
    }
    // Whatever was behind the clouds is either still there or found.
    const clouds = gardens.filter(({ kind }) => kind === 'clouds').length;
    expect(s.hidden?.places.length ?? 0).toBe(clouds);
    expect(clouds).toBeLessThanOrEqual(clouded);
    // In the unknown sky it waits beyond the edge until someone moves it.
    expect(isGround(s.board, s.storm) || gardens[s.storm]?.kind === 'edge').toBe(true);
    if (s.raider !== null && s.raider !== undefined)
      expect(['sky', 'edge']).toContain(gardens[s.raider]?.kind);
  }
  expect(pointsOf(s, s.turn)).toBeGreaterThanOrEqual(goalOf(s));
});
