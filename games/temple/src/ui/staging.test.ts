import { describe, expect, it } from 'vitest';

import { temple } from '../index';
import { openingTime, roundOverTime } from '../pace';
import type { Chamber, TempleState, TempleView } from '../types';
import { advance, idle, playTime, receive, type Staging, seen } from './staging';

const people = ['ana', 'ben', 'cy'];
const see = (state: TempleState) => temple.viewFor(state, 'ana');
function play(state: TempleState, ...moves: ('ready' | Chamber)[]) {
  let now = state;
  for (const move of moves) {
    const players = move === 'ready' ? now.players : [now.key];
    for (const player of players) {
      const of = now.players.find((p) => p !== player) ?? '';
      const door = (now.doors[of] ?? []).findIndex((d) => !d.open);
      if (move !== 'ready') {
        const doors = (now.doors[of] ?? []).map((d, i) =>
          i === door ? { ...d, holds: move } : d,
        );
        now = { ...now, doors: { ...now.doors, [of]: doors } };
      }
      const next = temple.apply(
        now,
        player,
        move === 'ready' ? { type: 'ready' } : { type: 'open', of, door },
      );
      if (!next.ok) throw new Error(next.error.message);
      now = next.state;
    }
  }
  return now;
}
const start = temple.create(people, 'staging', {});
const does = (staging: Staging) => staging.steps.map(({ act }) => act.do);
const watch = (...views: TempleView[]) => views.reduce(receive, idle);

describe('what is played on the table', () => {
  it('is the chambers being dealt, for a game that just began', () => {
    expect(does(watch(see(start)))).toEqual(['deal']);
  });

  it('is nothing for a game seen in the middle', () => {
    const later = see(play(start, 'ready', 'empty'));
    expect(does(watch(later))).toEqual([]);
    expect(seen(watch(later), later)).toBe(later);
  });

  it('is one opening, with the table as it was until it is over', () => {
    const [before, after] = [play(start, 'ready'), play(start, 'ready', 'gold')].map(see);
    if (before === undefined || after === undefined) throw new Error('two views');
    const playing = watch(before, after);
    expect(does(playing)).toEqual(['open']);
    expect(seen(playing, after)).toBe(before);
    expect(seen(advance(playing), after)).toBe(after);
  });

  it('holds the new view back even before it was received', () => {
    const [before, after] = [play(start, 'ready'), play(start, 'ready', 'gold')].map(see);
    if (before === undefined || after === undefined) throw new Error('two views');
    expect(seen(watch(before), after)).toBe(before);
  });

  it('is the torch and the new chambers, too, when that ends the round', () => {
    const before = see(play(start, 'ready', 'empty', 'empty'));
    const after = see(play(start, 'ready', 'empty', 'empty', 'gold'));
    let playing = watch(before, after);
    expect(does(playing)).toEqual(['open', 'round-over', 'deal']);
    playing = advance(playing);
    // The last chamber is seen open before the round is cleared away.
    const revealed = seen(playing, after);
    const opening = after.opened.at(-1);
    expect(revealed.round).toBe(1);
    expect(revealed.doors[opening?.of ?? '']?.[opening?.door ?? 0]).toBe('gold');
    expect([revealed.found.gold, revealed.left, revealed.key]).toEqual([
      1,
      0,
      opening?.of,
    ]);
    playing = advance(playing);
    expect(seen(playing, after)).toBe(after);
  });

  it('counts down what you have when a chamber of yours is opened', () => {
    let state = play(start, 'ready', 'empty', 'empty');
    state = { ...state, key: 'ben' };
    const before = see(state);
    const doors = {
      ...state.doors,
      ana: state.doors.ana?.map((d) => ({ ...d, holds: 'gold' as const })) ?? [],
    };
    const next = temple.apply({ ...state, doors }, 'ben', {
      type: 'open',
      of: 'ana',
      door: before.doors.ana?.indexOf(null) ?? 0,
    });
    if (!next.ok) throw new Error(next.error.message);
    const closed = before.doors.ana?.filter((d) => d === null).length ?? 0;
    const yours = { ...before, holds: { gold: closed, fire: 0, empty: 0 } };
    const playing = advance(watch(yours, see(next.state)));
    expect(seen(playing, see(next.state)).holds?.gold).toBe(closed - 1);
  });

  it('is one opening after another when they come faster than they are played', () => {
    const views = [
      play(start, 'ready'),
      play(start, 'ready', 'gold'),
      play(start, 'ready', 'gold', 'empty'),
    ].map(see);
    const [, middle, last] = views;
    if (middle === undefined || last === undefined) throw new Error('three views');
    let playing = watch(...views);
    expect(does(playing)).toEqual(['open', 'open']);
    playing = advance(playing);
    expect(seen(playing, last)).toBe(middle);
    expect(seen(advance(playing), last)).toBe(last);
  });

  it('is nothing for what happened while you were gone', () => {
    const before = see(play(start, 'ready'));
    const after = see(play(start, 'ready', 'gold', 'empty'));
    expect(does(watch(before, after))).toEqual([]);
    expect(seen(watch(before), after)).toBe(after);
  });

  it('passes on what changes without an opening', () => {
    const quiet = advance(watch(see(start)));
    const ready = temple.apply(start, 'ben', { type: 'ready' });
    if (!ready.ok) throw new Error('ready');
    const view = see(ready.state);
    expect(seen(quiet, view)).toBe(view);
    expect(does(receive(quiet, view))).toEqual([]);
  });
});

describe('how long it takes', () => {
  it('is longer only for an opening that could end the game, as everyone can see', () => {
    const base = { gold: 0, fire: 0, empty: 0 };
    const total = { gold: 5, fire: 2, empty: 8 };
    const usual = openingTime({ found: base, total }, 'empty');
    expect(openingTime({ found: { ...base, fire: 1 }, total }, 'empty')).toBeGreaterThan(
      usual,
    );
    expect(openingTime({ found: { ...base, gold: 4 }, total }, 'empty')).toBeGreaterThan(
      usual,
    );
    expect(openingTime({ found: { ...base, gold: 3 }, total }, 'empty')).toBe(usual);
  });

  it('is all that one move sets off, and nothing where nothing was opened', () => {
    const before = see(play(start, 'ready'));
    const once = see(play(start, 'ready', 'gold'));
    const round = see(play(start, 'ready', 'gold', 'empty', 'empty'));
    const last = see(play(start, 'ready', 'gold', 'empty'));
    expect(playTime(before, before)).toBe(0);
    expect(playTime(before, once)).toBe(openingTime(before, 'gold'));
    expect(playTime(last, round)).toBeGreaterThan(
      openingTime(last, 'empty') + roundOverTime,
    );
    // Whoever was away is shown how things are.
    expect(playTime(before, round)).toBe(0);
  });

  it('is not taken from the time for the next step', () => {
    let state = start;
    const steps = ['ready', 'empty', 'gold', 'empty', 'ready', 'fire'] as const;
    for (const step of steps) {
      const next = play(state, step);
      const shown = playTime(see(state), see(next));
      expect(temple.stepSeconds?.(next, 30)).toBeGreaterThanOrEqual(30 + shown / 1000);
      expect(temple.stepSeconds?.(next, 30)).toBeLessThan(31 + shown / 1000);
      expect(temple.standInPace?.(next)).toBeGreaterThan(shown);
      state = next;
    }
    expect(state.round).toBe(2);
    // The first chambers are dealt too.
    expect(temple.stepSeconds?.(start, 30)).toBeGreaterThan(30);
  });
});
