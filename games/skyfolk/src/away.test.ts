import { createRng } from '@mh-tabletop/platform';
import { expect, it } from 'vitest';

import { neighbours } from './island';
import { skyfolk } from './rules';
import { Game } from './testing';

const freeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const part of Object.values(value)) freeze(part);
  }
  return value;
};

it('makes only the moves of someone away that can’t wait, and changes no old state', () => {
  const seen = new Set<string>();
  for (let g = 0; g < 8; g++) {
    const rng = createRng(`away:${g}`);
    let state = freeze(
      skyfolk.create(['p1', 'p2', 'p3', 'p4'], `away-${g}`, { board: 'balanced' }),
    );
    while (skyfolk.result(state) === null) {
      for (const p of skyfolk.activePlayers(state)) {
        const move = skyfolk.autoMove?.(state, p);
        if (move === undefined) throw new Error('someone away can’t move');
        const next = skyfolk.apply(state, p, move);
        if (!next.ok) throw new Error(`${move.type}: ${next.error.message}`);
        seen.add(`${state.step.kind} ${move.type}`);
      }
      const player = skyfolk.activePlayers(state)[0] ?? '';
      const legal = skyfolk.legalIntents(state, player);
      const next = skyfolk.apply(state, player, legal[rng.int(legal.length)] as never);
      if (!next.ok) throw new Error(next.error.message);
      state = freeze(next.state);
    }
  }
  expect([...seen].sort()).toEqual([
    'act end',
    'board begin',
    'bridge place',
    'bridges build',
    'cottage place',
    'discard return',
    'first roll',
    'roll roll',
    'steal steal',
    'storm storm',
  ]);
});

it('sends the storm of someone away where nobody lives, if it can', () => {
  const g = new Game({ step: { kind: 'storm' }, cottages: { p2: [18, 31], p3: [0] } });
  const move = skyfolk.autoMove?.(g.state, 'p1');
  if (move?.type !== 'storm') throw new Error('the storm stays');
  expect(neighbours(g.state, move.to)).toEqual([]);
});

it('gives each interruption of a turn a clock of its own', () => {
  const g = new Game({ hands: { p1: [1, 1, 0, 0, 0] }, cottages: { p1: [18] } });
  const key = () => skyfolk.turnKey(g.state);
  const before = key();
  g.do('p1', { type: 'build', what: 'bridge', at: 22 });
  expect(key()).toBe(before);
  g.do('p1', { type: 'end' });
  const roll = key();
  expect(roll).not.toBe(before);
  g.roll('p2', 7);
  expect(key()).not.toBe(roll);
});

it('never takes time back that a step was given for what is shown', () => {
  const seconds = (g: Game) => skyfolk.stepSeconds?.(g.state, 30) ?? 0;
  const g = new Game({
    step: { kind: 'roll' },
    rolled: false,
    hands: { p1: [2, 0, 0, 0, 0], p2: [0, 1, 0, 0, 0] },
  });
  g.roll('p1', 6);
  const given = seconds(g);
  expect(given).toBeGreaterThan(30);
  g.do('p1', { type: 'offer', trade: [-1, 1, 0, 0, 0] });
  g.do('p2', { type: 'answer', offer: g.state.offers, yes: true });
  g.do('p2', { type: 'retract' });
  expect(seconds(g)).toBe(given);
  expect(g.refusal('p2', { type: 'retract' })).toBe('not_now');
  // The next turn has only what led to it.
  g.do('p1', { type: 'end' });
  expect(seconds(g)).toBeLessThan(given);
});

it('gives whoever goes first the time in which everyone’s dice are shown', () => {
  let s = skyfolk.create(['p1', 'p2', 'p3'], 'clock', { board: 'first' });
  let throws = 0;
  while (s.step.kind === 'first') {
    const next = skyfolk.apply(s, skyfolk.activePlayers(s)[0] ?? '', { type: 'roll' });
    if (!next.ok) throw new Error(next.error.message);
    s = next.state;
    throws++;
  }
  expect(skyfolk.stepSeconds?.(s, 30)).toBeGreaterThan(30 + throws * 1.7);
});
