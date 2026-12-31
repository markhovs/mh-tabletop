import { expect, it } from 'vitest';

import { Game } from '../testing';
import { viewFor } from '../view';
import { endingTime, finaleOf, partsOf, twilightAt, winText } from './finale';

const over = () =>
  viewFor(
    new Game({
      cottages: { p1: [29], p2: [31] },
      windmills: { p1: [44, 4] },
      cards: { p1: ['star-dome', 'stormcaller', 'wind-harp'] },
      circle: 'p1',
      step: { kind: 'over', winner: 'p1' },
    }).state,
    'p2',
  );

it('counts all that brings the winner points, one after the other', () => {
  const view = over();
  const { parts, won, clear, ends } = finaleOf(view);
  expect(parts.map(({ source, points, sum }) => [source, points, sum])).toEqual([
    ['cottage', 1, 1],
    ['windmill', 4, 5],
    ['circle', 2, 7],
    ['landmark', 1, 8],
    ['landmark', 1, 9],
  ]);
  expect(parts.at(-1)?.sum).toBe(view.points.p1);
  expect(parts.map(({ landmark }) => landmark)).toEqual([
    null,
    null,
    null,
    'star-dome',
    'wind-harp',
  ]);
  const times = [0, ...parts.map(({ at }) => at), won, clear, ends];
  expect(times).toEqual([...times].sort((a, b) => a - b));
  expect(endingTime(view)).toBe(ends);
});

it('counts lanterns, and every two kites', () => {
  const { state } = new Game({
    cottages: { p1: [29] },
    lanterns: { p1: 2, p2: 0 },
    kites: { p1: 5, p2: 1 },
    step: { kind: 'over', winner: 'p1' },
  });
  const view = viewFor(state, 'p1');
  const all = { ...view, lanterns: { p1: 2, p2: 0 }, kites: { p1: 5, p2: 1 } };
  const told = (id: string) =>
    partsOf(all, id).map(({ source, count, points }) => [source, count, points]);
  expect(told('p1')).toEqual([
    ['cottage', 1, 1],
    ['lantern', 2, 2],
    ['kite', 5, 2],
  ]);
  expect(told('p2')).toEqual([]);
});

it('tells the same points as the table for everyone', () => {
  const view = over();
  for (const id of view.players)
    expect(partsOf(view, id).reduce((sum, { points }) => sum + points, 0)).toBe(
      view.points[id],
    );
});

it('lets evening come only as someone gets close', () => {
  expect([0, 7, 8, 9].map((points) => twilightAt(points, 10))).toEqual([0, 0, 0.3, 0.55]);
});

it('names whoever won, you first', () => {
  const nameOf = (id: string) => ({ p1: 'Ana', p2: 'Ben', p3: 'Cy' })[id] ?? '';
  expect(winText(['p2'], 'p1', nameOf)).toBe('Ben wins!');
  expect(winText(['p1'], 'p1', nameOf)).toBe('You win!');
  expect(winText(['p2', 'p1'], 'p1', nameOf)).toBe('You and Ben win!');
  expect(winText(['p2', 'p3'], 'p1', nameOf)).toBe('Ben and Cy win!');
  expect(winText(['p2', 'p3'], null, nameOf)).toBe('Ben and Cy win!');
});
