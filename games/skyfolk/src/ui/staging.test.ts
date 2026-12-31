import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { SMALL } from '../land';
import { lengthOfAll } from '../pace';
import { skyfolk } from '../rules';
import { Game } from '../testing';
import type { SkyfolkState, SkyfolkView } from '../types';
import {
  finish,
  idle,
  isOpen,
  land,
  playTime,
  pointsSeen,
  receive,
  type Shown,
  type Staging,
  shownFrom,
} from './staging';

/** What the table shows without the cards by name, which only the newest view tells. */
const seen = ({ cards: _, ...shown }: Shown) => shown;

/** A whole game by chance, as `you` sees it after every move. */
function views(
  seed: string,
  you: string | null,
  count = 3,
  settings: Parameters<typeof skyfolk.create>[2] = { board: 'first' },
): SkyfolkView[] {
  const rng = createRng(seed);
  const players = Array.from({ length: count }, (_, i) => `p${i + 1}`);
  let s: SkyfolkState = skyfolk.create(players, seed, settings);
  const all = [skyfolk.viewFor(s, you)];
  while (skyfolk.result(s) === null) {
    const player = skyfolk.activePlayers(s)[0] ?? '';
    const legal = skyfolk.legalIntents(s, player);
    const intent = legal[rng.int(legal.length)];
    if (intent === undefined) throw new Error('nothing can be done');
    const next = skyfolk.apply(s, player, intent);
    if (!next.ok) throw new Error(next.error.message);
    s = next.state;
    all.push(skyfolk.viewFor(s, you));
  }
  return all;
}

const played = (staging: Staging): Staging => {
  const [step] = staging.steps;
  return step === undefined ? staging : played(finish(staging, step.id));
};

it('knows who acts after whoever’s turn it is, in a large game', () => {
  const next = (game: Game) => shownFrom(game.view('p2')).next;
  const game = new Game({ count: 6 });
  expect(next(game)).toBe('p4');
  expect(next(game.do('p1', { type: 'end' }))).toBeNull();
  expect(next(game.do('p4', { type: 'end' }))).toBe('p5');
  expect(next(new Game({ count: 4 }))).toBeNull();
  expect(
    next(new Game({ count: 6, turns: 0, step: { kind: 'cottage', placed: 3 } })),
  ).toBeNull();
});

describe('what the table shows on the way to a view', () => {
  it.each([
    ['p1', 3, 'none'],
    [null, 3, 'none'],
    ['p1', 6, 'none'],
    ['p1', 4, 'shores'],
    [null, 3, 'fog'],
    ['p2', 5, 'world'],
    ['p1', 4, 'lanterns'],
    [null, 6, 'lanterns'],
    ['p2', 3, 'kites'],
    ['p1', 6, 'kites'],
    ['p1', 3, 'roost'],
    ['p2', 4, 'roost'],
    [null, 6, 'roost'],
    ['p1', 4, 'wonders'],
    ['p2', 6, 'wonders'],
  ] as const)('is what each move led to, for %s of %i, map: %s', (you, count, map) => {
    const board = map === 'none' ? 'first' : 'free';
    const all = views('staging', you, count, { board, map });
    let compared = 0;
    for (let i = 0; i + 3 < all.length; i++) {
      const [from, a, b, to] = all.slice(i, i + 4);
      if (!from || !a || !b || !to) throw new Error('four views');
      // Three moves arrive as one.
      const { steps } = receive(receive(idle, from), to);
      for (const [before, between] of [
        [from, a],
        [a, b],
      ] as const) {
        // Nothing happened that could be shown, or the last step already shows more.
        if (between.total === before.total || between.total === to.total) continue;
        const step = steps.find(({ id }) => id === between.total - 1);
        if (step === undefined) continue;
        // Nothing tells that the turn goes on while the first cottages are placed.
        const turn = {
          ...(between.turns === 0 ? { turn: null } : {}),
          // Nor where the storm was before the host sent it on.
          ...(step.what.type === 'laid' ? { storm: 0 } : {}),
        };
        expect({ ...seen(step.after), ...turn }).toEqual({
          ...seen(shownFrom(between)),
          ...turn,
        });
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(200);
  });

  it('ends as the view says', () => {
    const all = views('ends', 'p2');
    let staging = idle;
    for (const view of all) staging = played(receive(staging, view));
    const last = all.at(-1);
    if (last === undefined) throw new Error('a game');
    expect(staging.shown).toEqual(shownFrom(last));
  });
});

const CORNER = 20;
const [EDGE = 0] = SMALL.corners[CORNER]?.edges ?? [];
const rich = () =>
  new Game({
    cottages: { p1: [CORNER] },
    hands: { p1: [3, 3, 3, 3, 3], p2: [2, 0, 0, 0, 0] },
  });

describe('a question', () => {
  it('waits until everything before it was shown', () => {
    const game = rich();
    let staging = receive(idle, game.view('p1'));
    expect(isOpen(staging, game.view('p1'))).toBe(true);
    game.do('p1', { type: 'end' });
    const view = game.view('p2');
    staging = receive(receive(idle, rich().view('p2')), view);
    expect(isOpen(staging, view)).toBe(false);
    expect(isOpen(played(staging), view)).toBe(true);
  });

  it('stays open while you build on', () => {
    const game = rich();
    let staging = receive(idle, game.view('p1'));
    game.do('p1', { type: 'build', what: 'bridge', at: EDGE });
    staging = receive(staging, game.view('p1'));
    expect(staging.steps).toHaveLength(1);
    expect(isOpen(staging, game.view('p1'))).toBe(true);
  });
});

describe('a step', () => {
  it('puts only what landed on the table until it is over', () => {
    const game = rich();
    const start = receive(idle, game.view('p1'));
    game.do('p1', { type: 'build', what: 'bridge', at: EDGE });
    const staging = receive(start, game.view('p1'));
    const id = staging.steps[0]?.id ?? -1;
    const some = land(staging, id, ['bridges']);
    expect(some.shown?.bridges).toEqual({ [EDGE]: 'p1' });
    expect(some.shown?.hand).toEqual([3, 3, 3, 3, 3]);
    expect(land(staging, id, null).shown?.hand).toEqual([2, 2, 3, 3, 3]);
    // Whatever comes late from a step that is over changes nothing.
    expect(land(staging, id + 1, null)).toBe(staging);
    expect(finish(staging, id + 1)).toBe(staging);
  });

  it('is not played out for a page that was asleep while many small moves came', () => {
    const all = views('asleep', 'p1').slice(0, 60);
    let staging = idle;
    for (const view of all) {
      staging = receive(staging, view);
      expect(staging.steps.length).toBeLessThanOrEqual(14);
    }
    const last = all.at(-1);
    if (last === undefined) throw new Error('a game');
    expect(played(staging).shown).toEqual(shownFrom(last));
  });

  it('is not shown to whoever missed too much, or came back to another game', () => {
    const all = views('missed', 'p1');
    const [first, last] = [all[0], all.at(-1)];
    if (!first || !last) throw new Error('a game');
    expect(receive(receive(idle, first), last).steps).toEqual([]);
    expect(receive(receive(idle, last), first).steps).toEqual([]);
  });
});

it('takes as long as everything that happened', () => {
  const game = rich();
  const before = game.view('p1');
  game.do('p1', { type: 'end' });
  const after = game.view('p1');
  expect(playTime(before, after)).toBe(
    lengthOfAll(after.happened.slice(before.total - after.total)),
  );
  expect(playTime(after, after)).toBe(0);
});

it('counts your hidden landmarks for you alone, and never twice', () => {
  const view = new Game({
    cottages: { p1: [CORNER] },
    cards: { p1: ['moon-gate', 'windfall'] },
  }).view('p1');
  const shown = shownFrom(view);
  expect(pointsSeen(shown, 'p1', 'p1')).toBe(2);
  expect(pointsSeen(shown, 'p1', null)).toBe(1);
});

it('counts them once all through the last move', () => {
  const game = new Game({
    windmills: { p1: [CORNER, 44, 4, 31] },
    cards: { p1: ['moon-gate'] },
    hands: { p1: [0, 0, 1, 1, 1] },
    deck: ['wind-harp'],
  });
  const before = receive(idle, game.view('p1'));
  game.do('p1', { type: 'buy' });
  let staging = receive(before, game.view('p1'));
  const seen = [];
  while (staging.steps[0] !== undefined && staging.shown !== null) {
    seen.push(pointsSeen(staging.shown, 'p1', 'p1'));
    staging = finish(staging, staging.steps[0].id);
  }
  if (staging.shown !== null) seen.push(pointsSeen(staging.shown, 'p1', 'p1'));
  expect(seen[0]).toBe(9);
  expect(seen.at(-1)).toBe(10);
  expect(seen.every((points) => points === 9 || points === 10)).toBe(true);
});

it('shows everyone’s dice for the first turn until it is clear who has it', () => {
  // Someone always wins in the end; enough games also have a tie.
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    let s: SkyfolkState = skyfolk.create(['p1', 'p2', 'p3'], `dice-${i}`, {
      board: 'first',
    });
    let staging = receive(idle, skyfolk.viewFor(s, 'p1'));
    expect(staging.shown).toMatchObject({ turn: null, throws: { thrown: {} } });
    while (s.step.kind === 'first') {
      const [player = ''] = skyfolk.activePlayers(s);
      const next = skyfolk.apply(s, player, { type: 'roll' });
      if (!next.ok) throw new Error(next.error.message);
      s = next.state;
      staging = receive(staging, skyfolk.viewFor(s, 'p1'));
      for (let [step] = staging.steps; step !== undefined; [step] = staging.steps) {
        const { what } = step;
        if (what.type === 'tied' || what.type === 'first') {
          seen.add(what.type);
          // The dice that decide lie there while everyone hears what they mean.
          const thrown = Object.values(staging.shown?.throws?.thrown ?? {});
          const sums = thrown.map(([a, b]) => a + b);
          expect(sums.length).toBeGreaterThan(1);
          if (what.type === 'first') expect(Math.max(...sums)).toBe(what.sum);
        }
        staging = finish(staging, step.id);
      }
    }
    expect(staging.shown).toMatchObject({ turn: s.turn, throws: null });
  }
  expect([...seen].sort()).toEqual(['first', 'tied']);
});

it('shows what an attack on the raiders costs, and the home once it is free', () => {
  const s = skyfolk.create(['p1', 'p2', 'p3', 'p4'], 'roost', { map: 'roost' });
  const view = skyfolk.viewFor(
    { ...s, airships: { 3: 'p1', 5: 'p1', 9: 'p2' }, stormships: [3, 9] },
    'p1',
  );
  const { at, lairs } = view.roosts?.p1 ?? { at: -1, lairs: 0 };
  const told = (more: SkyfolkView['happened']): SkyfolkView => ({
    ...view,
    total: view.total + more.length,
    happened: more,
  });
  const attacked = { type: 'attacked', by: 'p1', at, strength: 5, against: 1 } as const;
  const after = played(
    receive(
      receive(idle, view),
      told([
        { ...attacked, lairs, lost: [3, 5] },
        { type: 'turn', by: 'p2' },
      ]),
    ),
  );
  expect(after.steps).toEqual([]);
  let staging = receive(
    receive(idle, view),
    told([
      { ...attacked, lairs, lost: [3] },
      { ...attacked, lairs: 0, lost: [] },
      { type: 'freed', by: 'p1', at },
      { type: 'turn', by: 'p2' },
    ]),
  );
  const next = () => {
    const [step] = staging.steps;
    if (step === undefined) throw new Error('nothing left');
    staging = finish(staging, step.id);
    return staging.shown;
  };
  const points = view.points.p1 ?? 0;
  expect(next()).toMatchObject({ airships: { 5: 'p1', 9: 'p2' }, stormships: [9] });
  expect(next()?.roosts?.p1?.lairs).toBe(0);
  expect(next()).toMatchObject({
    homes: { [at]: { by: 'p1', windmill: false } },
    points: { p1: points + 1 },
  });
});
