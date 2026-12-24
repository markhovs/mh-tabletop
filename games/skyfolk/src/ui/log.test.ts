import { expect, it } from 'vitest';

import { Game } from '../testing';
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
