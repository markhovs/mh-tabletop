import { describe, expect, it } from 'vitest';

import { shootout } from '../rules';
import { does, givesIn, plays, type TestSeat, table } from '../testing';
import type { ShootoutState } from '../types';
import { cameFrom, LONGEST, newSince, script } from './script';

const four = (ana: TestSeat, ben: TestSeat = {}, deck: string[] = []) =>
  table({ ana, ben, cy: {}, dana: {} }, { deck });
/** What is played out for `you` between two states. */
const seen = (before: ShootoutState, after: ShootoutState, you: string | null = 'cy') => {
  const last = shootout.viewFor(before, you).log.at(-1)?.id ?? 0;
  return script(newSince(shootout.viewFor(after, you).log, last), you);
};
const acts = (...of: Parameters<typeof seen>) => seen(...of).map(({ act }) => act);

describe('what just happened, played out', () => {
  it('flies a shot to the discard pile, and fires it at its target', () => {
    const before = four({ hand: ['shot'] }, { hand: ['dodge'] });
    const after = plays(before, 'ana', 'shot', { target: 'ben' });
    const cues = seen(before, after);
    expect(cues.map(({ act }) => act)).toEqual([
      { do: 'fly', card: 'shot-0', from: { hand: 'ana' }, to: 'discard' },
      { do: 'shoot', by: 'ana', at: 'ben' },
    ]);
    // The shot goes off as the card lands, not before.
    expect(cues[1]?.at).toBeGreaterThan(cues[0]?.at ?? 0);
  });

  it('lets a dodge dodge, and a hit hurt', () => {
    const shot = plays(four({ hand: ['shot'] }, { hand: ['dodge'] }), 'ana', 'shot', {
      target: 'ben',
    });
    const dodged = does(shot, 'ben', { type: 'answer', card: 'dodge-0' });
    expect(acts(shot, dodged)).toEqual([
      { do: 'fly', card: 'dodge-0', from: { hand: 'ben' }, to: 'discard' },
      { do: 'dodge', who: 'ben' },
    ]);
    expect(acts(shot, givesIn(shot, 'ben'))).toEqual([
      { do: 'hit', who: 'ben', lives: 1 },
    ]);
  });

  it('lays cards where they go: in front of whoever played them, or of the prisoner', () => {
    const before = four({ hand: ['barrel', 'jail'] });
    const barrel = plays(before, 'ana', 'barrel');
    expect(acts(before, barrel)).toEqual([
      { do: 'fly', card: 'barrel-0', from: { hand: 'ana' }, to: { table: 'ana' } },
    ]);
    expect(acts(barrel, plays(barrel, 'ana', 'jail', { target: 'ben' }))).toEqual([
      { do: 'fly', card: 'jail-0', from: { hand: 'ana' }, to: { table: 'ben' } },
    ]);
  });

  it('shows cards nobody may know face down, and leaves your own to your hand', () => {
    const before = four({ hand: ['stagecoach'] });
    const after = plays(before, 'ana', 'stagecoach');
    const back = { do: 'fly', card: null, from: 'deck', to: { hand: 'ana' } };
    expect(acts(before, after).slice(1)).toEqual([back, back]);
    expect(acts(before, after, 'ana')).toHaveLength(1);
  });

  it('holds up a flipped card before it is discarded', () => {
    const shot = plays(
      four({ hand: ['shot'] }, { table: ['barrel'] }, ['5♥']),
      'ana',
      'shot',
      {
        target: 'ben',
      },
    );
    const cues = seen(shot, does(shot, 'ben', { type: 'barrel' }));
    expect(cues.map(({ act }) => act)).toEqual([
      { do: 'show', card: 'saloon-0', to: 'discard' },
      { do: 'dodge', who: 'ben' },
    ]);
    // Long enough to read it.
    expect((cues[1]?.at ?? 0) - (cues[0]?.at ?? 0)).toBeGreaterThan(700);
  });

  it('never takes longer than a moment, however much happens', () => {
    const before = table(
      {
        ana: { hand: ['gatling'] },
        ben: {},
        cy: {},
        dana: { lives: 1, hand: [], table: ['barrel', 'scope', 'mustang'] },
        eve: {},
        finn: {},
        gus: {},
      },
      {},
    );
    let after = plays(before, 'ana', 'gatling');
    while (after.steps.at(-1)?.t === 'dodge') {
      after = givesIn(after, after.steps.at(-1)?.player ?? '');
    }
    const cues = seen(before, after, null);
    expect(cues.length).toBeGreaterThan(8);
    expect(Math.max(...cues.map(({ at }) => at))).toBeLessThanOrEqual(LONGEST);
    const times = cues.map(({ at }) => at);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
  });

  it('plays nothing for someone who was away while a lot happened', () => {
    const entries = Array.from({ length: 30 }, (_, id) => ({
      id,
      what: 'loses' as const,
      player: 'ana',
    }));
    expect(script(entries, 'ben')).toEqual([]);
    // Nor for someone who has just sat down.
    expect(newSince(entries, null)).toEqual([]);
  });
});

describe('where your new cards come from', () => {
  it('is the deck, or the person they were taken from', () => {
    const before = four(
      { hand: ['steal', 'steal'] },
      { hand: ['beer'], table: ['scope'] },
    );
    const one = plays(before, 'ana', 'steal', { target: 'ben', take: 'scope-0' });
    const two = plays(one, 'ana', 'steal', { target: 'ben', take: 'hand' });
    const view = shootout.viewFor(two, 'ana');
    const entries = newSince(
      view.log,
      shootout.viewFor(before, 'ana').log.at(-1)?.id ?? 0,
    );
    expect(cameFrom(['scope-0', 'beer-0'], entries, 'ana')).toEqual({
      'scope-0': { table: 'ben' },
      'beer-0': { hand: 'ben' },
    });
    expect(cameFrom(['shot-4'], [], 'ana')).toEqual({ 'shot-4': 'deck' });
  });
});
