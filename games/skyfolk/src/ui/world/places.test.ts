import { expect, it } from 'vitest';

import { skyfolk } from '../../rules';
import type { Board } from '../../types';
import { goesOn } from './places';

const NAMES = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
const laid = (seed: string, map: 'islands' | 'fog', count = 6): Board =>
  skyfolk.create(NAMES.slice(0, count), seed, { map }).board;

it('is the same island when clouds opened or a harbour was added', () => {
  const board = laid('one', 'fog', 4);
  const hex = board.gardens.findIndex(({ kind }) => kind === 'clouds');
  const opened = { ...board, gardens: board.gardens.with(hex, { good: 1, number: 5 }) };
  expect(goesOn(board, opened)).toBe(true);
  const [first] = board.harbours;
  if (first === undefined) throw new Error('harbours');
  expect(goesOn({ ...board, harbours: [] }, { ...board, harbours: [first] })).toBe(true);
});

it('is another island when only the harbours trade something else', () => {
  const board = laid('one', 'islands');
  // Six have the same gardens every time there.
  const other = ['two', 'three', 'four'].map((seed) => laid(seed, 'islands'));
  for (const next of other) expect(next.gardens).toEqual(board.gardens);
  expect(other.some((next) => !goesOn(board, next))).toBe(true);
  expect(goesOn(board, structuredClone(board))).toBe(true);
});
