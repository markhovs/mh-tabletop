import { createRng } from '@mh-tabletop/platform';
import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { boxFor, KITES } from './content';
import { airshipsOf, bridgesOf } from './island';
import { chartOf, isGround, landOf } from './maps';
import { skyfolk } from './rules';
import { goalOf, pointsOf } from './state';
import { levelOf, STEPS } from './wonders';

const TABLES = [
  { players: 3, map: 'shores' },
  { players: 4, map: 'fog' },
  { players: 6, map: 'shores' },
  { players: 3, map: 'islands' },
  { players: 5, map: 'fog' },
  { players: 4, map: 'desert' },
  { players: 4, map: 'world' },
  { players: 6, map: 'world' },
  { players: 3, map: 'lanterns' },
  { players: 6, map: 'lanterns' },
  { players: 4, map: 'kites' },
  { players: 5, map: 'kites' },
  { players: 3, map: 'roost' },
  { players: 4, map: 'roost' },
  { players: 6, map: 'roost' },
  { players: 4, map: 'wonders' },
  { players: 6, map: 'wonders' },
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
  const first = skyfolk.create(players, 'whole', { map });
  const cardsAtFirst = first.hidden?.cards?.length ?? 0;
  let s = first;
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
    // Whatever lay at the islands is still there, or was found once.
    const lying = Object.values(s.gifts ?? {});
    expect(s.hidden?.cards?.length ?? 0).toBe(
      lying.filter(({ kind }) => kind === 'card').length,
    );
    const found = Object.values(s.lanterns ?? {}).reduce((a, b) => a + b, 0);
    const harbours = [...s.board.harbours, ...Object.values(s.kept ?? {}).flat()];
    if (s.gifts !== undefined && first.gifts !== undefined)
      expect(lying.length + found + harbours.length).toBe(
        Object.keys(first.gifts).length - (cardsAtFirst - (s.hidden?.cards?.length ?? 0)),
      );
    if (s.villages !== undefined) {
      const villages = Object.values(s.villages);
      const flying = villages.reduce((sum, { left }) => sum + left, s.spare ?? 0);
      const own = Object.values(s.kites ?? {});
      expect(own.reduce((sum, n) => sum + n, flying)).toBe(
        villages.length * KITES.each + KITES.spare,
      );
      for (const n of [...own, s.spare ?? 0, ...villages.map(({ left }) => left)])
        expect(n).toBeGreaterThanOrEqual(0);
      expect(s.route).toBeNull();
    }
    if (s.gifts !== undefined || s.villages !== undefined)
      for (const at of Object.keys(s.homes).map(Number))
        expect(
          land.corners[at]?.hexes.some((h) => (gardens[h]?.number ?? null) !== null),
        ).toBe(true);
    // Whatever was behind the clouds is either still there or found.
    const clouds = gardens.filter(({ kind }) => kind === 'clouds').length;
    expect(s.hidden?.places.length ?? 0).toBe(clouds);
    expect(clouds).toBeLessThanOrEqual(clouded);
    // In the unknown sky it waits beyond the edge until someone moves it.
    if (s.roosts !== undefined) expect(s.storm).toBe(-1);
    else
      expect(isGround(s.board, s.storm) || gardens[s.storm]?.kind === 'edge').toBe(true);
    for (const edge of s.stormships ?? []) expect(s.airships?.[edge]).toBeDefined();
    for (const [p, { at, landing, lairs }] of Object.entries(s.roosts ?? {})) {
      expect(s.homes[at]?.by).toBe(lairs > 0 ? undefined : p);
      expect(s.homes[landing]?.by ?? p).toBe(p);
    }
    const claimed = Object.values(s.wonders ?? {}).flatMap(({ by }) => by ?? []);
    expect(new Set(claimed).size).toBe(claimed.length);
    if (s.raider !== null && s.raider !== undefined)
      expect(['sky', 'edge']).toContain(gardens[s.raider]?.kind);
  }
  // Only the villages can end it without anyone having all the points.
  if (s.step.kind === 'over' && s.step.last)
    expect(Object.values(s.villages ?? {}).filter(({ left }) => left > 0).length).toBe(
      KITES.last,
    );
  else
    expect(levelOf(s, s.turn) === STEPS || pointsOf(s, s.turn) >= goalOf(s)).toBe(true);
  if (s.roosts !== undefined) expect(s.roosts[s.turn]?.lairs).toBe(0);
});
