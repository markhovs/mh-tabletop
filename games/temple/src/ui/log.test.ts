import { expect, it } from 'vitest';

import { temple } from '../index';
import type { TempleView } from '../types';
import { history } from './log';

const view: TempleView = {
  ...temple.viewFor(temple.create(['ana', 'ben', 'cy'], 'log', {}), 'ana'),
  round: 2,
  opened: [
    { round: 1, by: 'ana', of: 'ben', door: 0, found: 'gold' },
    { round: 1, by: 'ben', of: 'ana', door: 3, found: 'empty' },
    { round: 1, by: 'ana', of: 'cy', door: 1, found: 'fire' },
    { round: 2, by: 'cy', of: 'ana', door: 0, found: 'empty' },
  ],
};
const names: Record<string, string> = { ana: 'Ana', ben: 'Ben', cy: 'Cy' };

it('tells what was opened, and when a round began', () => {
  const lines = history(view, (id) => names[id] ?? '');
  expect(lines.map(({ seatId = '', text }) => `${names[seatId] ?? '-'} ${text}`)).toEqual(
    [
      'Ana opened Ben’s chamber: gold',
      'Ben opened Ana’s chamber: empty',
      'Ana opened Cy’s chamber: fire',
      '- Round 2 began, with 4 chambers each',
      'Cy opened Ana’s chamber: empty',
    ],
  );
  expect(new Set(lines.map(({ id }) => id)).size).toBe(lines.length);
});

it('announces the next round once its chambers are dealt', () => {
  const waiting = { ...view, opened: view.opened.slice(0, 3) };
  expect(history(waiting, (id) => id).at(-1)?.text).toContain('Round 2 began');
});
