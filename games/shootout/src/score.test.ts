import type { FinishedGame } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { shootout } from './rules';
import { sheriffOf, sidesOf } from './score';
import { plays, table } from './testing';

const gone = { out: true };

const game = (side: string, sheriff: string, number = 1): FinishedGame => ({
  number,
  players: [
    { id: 'ana', name: 'Ana' },
    { id: 'ben', name: 'Ben' },
  ],
  winners: [],
  summary: { side, sheriff },
});

describe('what the score keeps of a shootout', () => {
  it('is the side that won and who was the sheriff', () => {
    const s = plays(
      table({
        ana: { hand: ['shot', 'beer'], table: ['scope'] },
        ben: { lives: 1, hand: [], role: 'outlaw' },
        cy: { ...gone, role: 'deputy' },
        dana: { ...gone, role: 'renegade' },
        eve: { ...gone, role: 'outlaw' },
      }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    expect(s.won?.side).toBe('law');
    expect(shootout.summarize?.(s)).toEqual({ side: 'law', sheriff: 'ana' });
  });
});

describe('the sides at a table', () => {
  it('counts how often each side won', () => {
    const games = [game('law', 'ana'), game('outlaws', 'ben'), game('outlaws', 'ana')];
    expect(sidesOf(games)).toEqual({ law: 1, outlaws: 2, renegade: 0 });
  });

  it('passes over a game it can’t read, such as one from before there was a score', () => {
    const odd = { ...game('law', 'ana'), summary: null };
    const strange = {
      ...game('law', 'ana'),
      summary: { side: 'aliens', sheriff: 'ana' },
    };
    expect(sidesOf([odd, strange, game('renegade', 'ben')])).toEqual({
      law: 0,
      outlaws: 0,
      renegade: 1,
    });
  });
});

describe('a player as the sheriff', () => {
  it('counts the games they were sheriff, and those the law won', () => {
    const games = [game('law', 'ana'), game('outlaws', 'ana'), game('law', 'ben')];
    expect(sheriffOf(games, 'ana')).toEqual({ games: 2, won: 1 });
    expect(sheriffOf(games, 'cy')).toEqual({ games: 0, won: 0 });
  });
});
