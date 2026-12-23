import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { mutiny } from '../index';
import { lengthOf } from '../pace';
import { Game } from '../testing';
import { finish, idle, isStill, playTime, receive, type Staging } from './staging';

const viewOf = (g: Game, you = 'p1') => mutiny.viewFor(g.state, you);

/** Plays everything that waits, and says what it was. */
function playAll(staging: Staging) {
  const played: string[] = [];
  let now = staging;
  for (let step = now.steps[0]; step !== undefined; step = now.steps[0]) {
    played.push(step.what.type);
    now = finish(now, step.id);
  }
  return { now, played };
}

describe('what is shown on the table', () => {
  it('is what a view says, for someone who comes into a game', () => {
    const g = new Game({ hands: ['q s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'tax' });
    const { shown, steps } = receive(idle, viewOf(g, 'p2'));
    expect(steps).toEqual([]);
    expect(shown.claims).toEqual([
      { by: 'p1', who: 'quartermaster', does: { act: 'tax', at: null } },
    ]);
  });

  it('comes in the order it happened, and ends as the view is', () => {
    const g = new Game({ hands: ['q s', '-m v', 'e e'] });
    let staging = receive(idle, viewOf(g));
    g.do('p1', { type: 'act', act: 'tax' }).do('p2', { type: 'challenge', of: 'p1' });
    staging = receive(staging, viewOf(g));
    g.do('p1', { type: 'show', yes: true });
    const view = viewOf(g);
    const { now, played } = playAll(receive(staging, view));
    expect(played).toEqual(['act', 'challenge', 'proof', 'lost', 'out', 'gain']);
    expect(isStill(now, view)).toBe(true);
    expect(now.shown).toMatchObject({ cells: view.cells, turn: 'p3', claims: [] });
  });

  it('lets a block that was true stand, and takes away one that was not', () => {
    const start = () => {
      const g = new Game({ hands: ['s s', 'q v', 'e e'] });
      const staging = receive(idle, viewOf(g));
      g.do('p1', { type: 'act', act: 'supply' })
        .do('p2', { type: 'block', who: 'quartermaster' })
        .do('p3', { type: 'block', who: 'quartermaster' });
      return { g, staging: playAll(receive(staging, viewOf(g))).now };
    };
    for (const [of, left] of [
      ['p2', ['p2', 'p3']],
      ['p3', ['p2']],
    ] as const) {
      const { g, staging } = start();
      expect(staging.shown.claims.map(({ by }) => by)).toEqual(['p2', 'p3']);
      g.do('p1', { type: 'challenge', of });
      g.do(of, { type: 'show', yes: of === 'p2' });
      const { now } = playAll(receive(staging, viewOf(g)));
      expect(now.shown.claims.map(({ by }) => by)).toEqual(left);
    }
  });

  it('does not tell what is new before it was shown', () => {
    const g = new Game({ hands: ['q s', 'm v', 'e e'], cells: [7] });
    let staging = receive(idle, viewOf(g, 'p2'));
    g.do('p1', { type: 'act', act: 'airlock', at: 'p2' });
    g.do('p2', { type: 'lose', card: 0 });
    staging = receive(staging, viewOf(g, 'p2'));
    expect(staging.shown.hand?.map(({ lost }) => lost)).toEqual([false, false]);
    expect(staging.shown.cells.p1).toBe(7);
    const { now } = playAll(staging);
    expect(now.shown.hand?.map(({ lost }) => lost)).toEqual([true, false]);
  });

  it('takes as long as the frame is told, in whole games', () => {
    for (let g = 0; g < 40; g++) {
      const rng = createRng(`staging-${g}`);
      const players = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].slice(0, 2 + (g % 5));
      let state = mutiny.create(players, `staging-${g}`, {});
      let view = mutiny.viewFor(state, 'p1');
      let staging = receive(idle, view);
      while (mutiny.result(state) === null) {
        const active = mutiny.activePlayers(state);
        const player = active[rng.int(active.length)] ?? '';
        const legal = mutiny.legalIntents(state, player);
        const intent = legal[rng.int(legal.length)];
        if (intent === undefined) throw new Error('nothing to do');
        const next = mutiny.apply(state, player, intent);
        if (!next.ok) throw new Error(next.error.message);
        state = next.state;
        const after = mutiny.viewFor(state, 'p1');
        staging = receive(staging, after);
        const time = staging.steps.reduce((sum, { what }) => sum + lengthOf(what), 0);
        expect(time).toBe(playTime(view, after));
        // What was rolled forward is what the view says, step by step.
        const last = staging.steps.at(-1);
        for (const { what, after: shown } of staging.steps) {
          expect(Object.values(shown.cells).every((cells) => cells >= 0)).toBe(true);
          if (what === last?.what) expect(shown.cards).toEqual(after.cards);
        }
        view = after;
        staging = playAll(staging).now;
        expect(staging.shown.hand).toEqual(view.hand);
        expect(staging.shown.cells).toEqual(view.cells);
      }
    }
  });
});
