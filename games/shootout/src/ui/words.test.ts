import { createRng } from '@mh-tabletop/platform';
import { expect, it } from 'vitest';

import { shootout } from '../rules';
import { events } from '../content/events';
import type { EventId, Intent, ShootoutState } from '../types';
import { history } from './log';
import { offer, targets } from './play';
import { bill, sign } from './sign';

const nameOf = (id: string) => id.toUpperCase();
const ids = ['a', 'b', 'c', 'd', 'e'];

/** Everything the game says to `id`, as they hold up each card in turn. */
function wordsFor(s: ShootoutState, id: string | null) {
  const view = shootout.viewFor(s, id);
  const cards = [...view.hand, ...(offer(view, null)?.cards ?? [])];
  const focuses = [null, ...cards.map((card) => ({ on: 'card', card }) as const)];
  return [
    ...history(view, nameOf).map(({ text }) => text),
    ...focuses.flatMap((focus) => {
      const open = bill(view, focus, nameOf);
      return [
        sign(view, focus, nameOf),
        ...(open === null ? [] : [open.title, open.text, open.hint]),
        ...(open?.buttons.map(({ label }) => label) ?? []),
      ].filter((text) => text !== null);
    }),
  ];
}

/** Plays `s` by chance, for at most `most` moves, and gathers all that is said. */
function talk(start: ShootoutState, seed: string, most: number, said: Set<string>) {
  const rng = createRng(seed);
  let s = start;
  for (let moves = 0; moves < most && s.won === null; moves++) {
    const [player = ''] = shootout.activePlayers(s);
    for (const id of [player, 'a', null]) {
      for (const text of wordsFor(s, id)) said.add(text);
    }
    const view = shootout.viewFor(s, player);
    // Whoever is asked can answer on the sign, with a card, or by a tap on someone.
    const ways = bill(view, null, nameOf)?.buttons.length ?? 0;
    const onCards = view.moves.some((move) => 'card' in move || move.type === 'end');
    const onPeople = targets(view, null).size > 0;
    expect(ways > 0 || onCards || onPeople, view.asking?.t).toBe(true);
    const move = view.moves[rng.int(view.moves.length)] as Intent;
    const result = shootout.apply(s, player, move);
    if (!result.ok) throw new Error(result.error.code);
    s = result.state;
  }
}

const makesSense = (said: ReadonlySet<string>) => {
  for (const text of said) {
    expect(text).not.toMatch(/null|undefined|NaN|\[object|^\s*$/);
  }
};

it('always has the words for what is going on, and a way to answer', () => {
  const said = new Set<string>();
  for (let game = 0; game < 25; game++) {
    talk(shootout.create(ids, `words-${game}`, {}), `words-${game}`, 400, said);
  }
  expect(said.size).toBeGreaterThan(200);
  makesSense(said);
});

it.each(Object.keys(events) as EventId[])('has them for %s, too', (event) => {
  const said = new Set<string>();
  for (let game = 0; game < 3; game++) {
    const s = shootout.create(ids, `${event}-${game}`, { events: 'town', cowtown: true });
    if (s.events === null) throw new Error('no events');
    s.events.coming = Array(40).fill(event);
    talk(s, `${event}-${game}`, 250, said);
  }
  makesSense(said);
});
