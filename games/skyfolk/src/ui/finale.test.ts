import { expect, it } from 'vitest';

import { Game } from '../testing';
import { viewFor } from '../view';
import { endingTime, finaleOf, partsOf, twilightAt } from './finale';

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
