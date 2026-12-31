import { expect, it } from 'vitest';

import { told } from '../content/words';
import { Game } from '../testing';
import type { Happening } from '../types';
import { history } from './log';

const nameOf = (id: string) => ({ p1: 'Ana', p2: 'Ben', p3: 'Cy' })[id] ?? id;

it('tells what happened, and only to those who may know', () => {
  const game = new Game({
    hands: { p1: [0, 4, 0, 0, 0], p2: [0, 0, 1, 0, 0] },
    step: { kind: 'steal', from: ['p2'] },
  });
  game.do('p1', { type: 'steal', from: 'p2' });
  game.do('p1', { type: 'supply', trade: [1, -4, 0, 0, 0] });
  const told = (you: string | null) =>
    history(game.view(you), nameOf).map(({ seatId, text }) => `${seatId}: ${text}`);
  expect(told('p1')).toEqual([
    'p1: took 1 silk from Ben.',
    'p1: traded 4 amber for 1 bloomwood with the supply.',
  ]);
  expect(told('p3')[0]).toBe('p1: took a good from Ben.');
  expect(told(null)[0]).toBe('p1: took a good from Ben.');
});

it('gives every line a name of its own that stays', () => {
  const game = new Game();
  const before = history(game.view('p1'), nameOf);
  game.do('p1', { type: 'end' }).roll('p2', 6);
  const after = history(game.view('p1'), nameOf);
  const ids = after.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toEqual(expect.arrayContaining(before.map(({ id }) => id)));
});

it('says which of two villages gave nothing', () => {
  const kites = (from: number[], short: number[]) =>
    told(
      {
        type: 'kites',
        from: from.map((at) => ({ at, to: ['p1'], spare: 0 })),
        short,
      },
      (id) => id,
    ).map(({ text }) => text);
  expect(kites([], [3])).toEqual([
    'There were too few kites for everyone, so nobody got one.',
  ]);
  expect(kites([2], [3])).toEqual([
    'got a kite.',
    'The other village had too few kites for everyone, so it gave none.',
  ]);
});

it('tells of raids and attacks in words that are right for you too', () => {
  const texts = [
    { type: 'raided', who: 'p1', strength: 3, against: 0, count: 0, lost: null },
    { type: 'raided', who: 'p1', strength: 3, against: 0, count: 2, lost: null },
    { type: 'raided', who: 'p1', strength: 3, against: 3, count: 0, lost: null },
    { type: 'raided', who: 'p1', strength: 3, against: 4, count: 0, lost: null },
    { type: 'attacked', by: 'p1', at: 1, strength: 2, against: 3, lairs: 0, lost: [] },
    { type: 'attacked', by: 'p1', at: 1, strength: 3, against: 3, lairs: 2, lost: [4] },
    { type: 'freed', by: 'p1', at: 1 },
  ] satisfies Happening[];
  expect(
    texts.flatMap((what) => told(what, () => 'you', true)).map(({ text }) => text),
  ).toEqual([
    'had nothing for the raiders to take (raiders 3, stormships 0).',
    'lost 2 goods to the raiders (raiders 3, stormships 0).',
    'held out against the raiders (raiders 3, stormships 3).',
    'drove the raiders off (raiders 3, stormships 4).',
    'won at the roost (raiders 2, stormships 3): the last lair is gone.',
    'lost 1 airship at the roost (raiders 3, stormships 3).',
    'won back a lost home!',
  ]);
});
