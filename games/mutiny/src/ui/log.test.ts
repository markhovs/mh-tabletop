import { expect, it } from 'vitest';

import { mutiny } from '../index';
import { Game } from '../testing';
import { history } from './log';

it('tells who did what, in order', () => {
  const names: Record<string, string> = { p1: 'Ana', p2: 'Ben', p3: 'Cy' };
  const nameOf = (id: string) => names[id] ?? '';
  const g = new Game({ hands: ['e s', '-m v', 'e q'], cells: [4, 2, 2] });
  g.do('p1', { type: 'act', act: 'sabotage', at: 'p2' }).pass();
  g.do('p2', { type: 'block', who: 'engineer' });
  g.do('p3', { type: 'challenge', of: 'p2' }).do('p2', { type: 'show', yes: false });
  const lines = history(mutiny.viewFor(g.state, 'p1'), nameOf);
  expect(lines.map(({ seatId = '', text }) => `${nameOf(seatId)} ${text}`)).toEqual([
    'Ana claimed the Saboteur, to sabotage Ben',
    'Ben blocked as Engineer',
    'Cy challenged Ben',
    'Ben did not show the Engineer',
    'Ben lost the Envoy for a bluff',
    'Ben is out of the game',
  ]);
  expect(new Set(lines.map(({ id }) => id)).size).toBe(lines.length);
});
