import { describe, expect, it } from 'vitest';

import { shootout } from '../rules';
import { does, givesIn, plays, table } from '../testing';
import type { ShootoutState } from '../types';
import { history } from './log';

const nameOf = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);
const told = (s: ShootoutState, id: string | null = null) =>
  history(shootout.viewFor(s, id), nameOf).map(
    ({ seatId, text }) => `${nameOf(seatId ?? '')} ${text}`,
  );

describe('the table log', () => {
  it('tells a shot from beginning to end', () => {
    const s = givesIn(
      plays(
        table({
          ana: { hand: ['shot'] },
          ben: { lives: 1, hand: ['beer'] },
          cy: {},
          dana: {},
        }),
        'ana',
        'shot',
        { target: 'ben' },
      ),
      'ben',
    );
    const over = givesIn(s, 'ben');
    expect(told(over)).toEqual([
      'Ana plays Shot on Ben',
      'Ben loses a life',
      'Ben is out, thanks to Ana. Role: Outlaw',
      'Ana draws 3 cards',
    ]);
  });

  it('tells a dodge, with a card or behind a barrel', () => {
    const shot = (deck: string[]) =>
      plays(
        table(
          {
            ana: { hand: ['shot'] },
            ben: { hand: ['dodge'], table: ['barrel'] },
            cy: {},
            dana: {},
          },
          { deck },
        ),
        'ana',
        'shot',
        { target: 'ben' },
      );
    const ducked = does(shot(['5♥']), 'ben', { type: 'barrel' });
    expect(told(ducked).slice(1)).toEqual(['Ben flips 5♥', 'Ben dodges']);
    const played = does(shot([]), 'ben', { type: 'answer', card: 'dodge-0' });
    expect(told(played).slice(1)).toEqual(['Ben dodges with Dodge']);
  });

  it('names a taken card only if everyone saw it', () => {
    const s = table({
      ana: { hand: ['steal', 'steal'] },
      ben: { hand: ['beer'], table: ['scope'] },
      cy: {},
      dana: {},
    });
    const seen = plays(s, 'ana', 'steal', { target: 'ben', take: 'scope-0' });
    const unseen = plays(seen, 'ana', 'steal', { target: 'ben', take: 'hand' });
    expect(told(unseen, 'cy')).toEqual([
      'Ana plays Pickpocket on Ben',
      'Ana takes Scope from Ben',
      'Ana plays Pickpocket on Ben',
      'Ana takes a card from Ben',
    ]);
  });

  it('tells of the dynamite and the jail', () => {
    const s = table(
      { ana: { table: ['dynamite', 'jail'] }, ben: {}, cy: {}, dana: {} },
      { at: 'begin', deck: ['5♠'] },
    );
    const lines = told(s).join('\n');
    expect(lines).toContain('Ana flips 5♠');
    expect(lines).toContain('Ana is caught in the blast of the Dynamite');
    expect(lines).toContain('Ana loses 3 lives');
    expect(lines).toMatch(/Ana (gets out of|stays in) Jail/);
  });

  it('keeps each line’s id from one view to the next, and for everyone', () => {
    const s = table({ ana: { hand: ['stagecoach', 'beer'] }, ben: {}, cy: {}, dana: {} });
    const first = plays(s, 'ana', 'stagecoach');
    const then = does(first, 'ana', { type: 'play', card: 'beer-0' });
    const ids = (state: ShootoutState, id: string | null) =>
      history(shootout.viewFor(state, id), nameOf).map((line) => line.id);
    expect(ids(then, 'ben').slice(0, 2)).toEqual(ids(first, 'ana'));
    expect(ids(then, null)).toEqual(ids(then, 'ana'));
    expect(new Set(ids(then, null)).size).toBe(3);
  });
});
