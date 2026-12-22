import { shootout } from '@mh-tabletop/game-shootout';
import type { EventId } from '@mh-tabletop/game-shootout/testing';

import { gameEntry } from '../games';
import { crowd } from './crowd';
import { playingView } from './fixtures';

const found = gameEntry('shootout');
if (found === undefined) throw new Error('the game is registered');
export const entry = found;

/** At most one weapon and one of each other card can lie in front of someone. */
export const LAID = [
  'range5-0',
  'barrel-0',
  'mustang-0',
  'scope-0',
  'jail-0',
  'dynamite-0',
];

const seenBy = (
  state: ReturnType<typeof shootout.create>,
  ids: string[],
  you: string | null = 'seat_ana',
) =>
  playingView({
    gameId: 'shootout',
    seats: crowd(ids.length),
    players: ids,
    you,
    watcher: you === null ? 'watcher' : null,
    turn: {
      activeSeatIds: [state.turn.player],
      deadline: Date.now() + 40_000,
      seconds: 60,
    },
    game: shootout.viewFor(state, you),
  });
export const seenByAna = (state: ReturnType<typeof shootout.create>, ids: string[]) =>
  seenBy(state, ids);

/**
 * A game in which everyone has `laid` cards in front of them, seen by the first
 * player or someone watching, and with `event` in force if there is one.
 */
export function busy(
  players: number,
  laid: number,
  { watched = false, event }: { watched?: boolean; event?: EventId } = {},
) {
  const ids = crowd(players).map((seat) => seat.id);
  // Three and eight play only with Cowtown.
  const state = shootout.create(ids, 'crowded', {
    cowtown: players < 4 || players > 7,
    events: event === undefined ? 'off' : 'both',
  });
  if (event !== undefined && state.events !== null) state.events.now = event;
  for (const person of Object.values(state.people)) person.table = LAID.slice(0, laid);
  state.discard = ['beer-2'];
  return watched ? seenBy(state, ids, null) : seenByAna(state, ids);
}

/** Phones upright and on their side, tablets, and a wide screen. */
export const SCREENS = [
  [390, 844],
  [390, 664],
  [360, 640],
  [844, 390],
  [740, 340],
  [820, 1180],
  [1180, 820],
  [1600, 900],
] as const;

/** Where everything on the table is, by name; what lies in front of someone is one thing. */
export function placed(): [string, DOMRect][] {
  const named = (what: string, attribute: string) =>
    [...document.querySelectorAll(what)].map((el): [string, DOMRect] => [
      el.getAttribute(attribute) ?? '',
      el.getBoundingClientRect(),
    ]);
  const laid = [...document.querySelectorAll(IN_FRONT)].map((list): [string, DOMRect] => {
    const boxes = [...list.children].map((card) => card.getBoundingClientRect());
    const left = Math.min(...boxes.map((b) => b.left));
    const right = Math.max(...boxes.map((b) => b.right));
    const { top, height } = (list.children[0] ?? list).getBoundingClientRect();
    return [
      list.getAttribute('aria-label') ?? '',
      new DOMRect(left, top, right - left, height),
    ];
  });
  return [
    ...named('[data-seat-anchor]', 'data-seat-anchor'),
    ...laid,
    ...named('[aria-label="Deck"], [aria-label="Discard pile"]', 'aria-label'),
  ];
}

/** The cards laid in front of each player. */
export const IN_FRONT = '[aria-label^="In front of"]';

/** What is partly off a screen of this size, by name. */
export const outside = (
  things: readonly (readonly [string, DOMRect])[],
  width: number,
  height: number,
) =>
  things
    .filter(
      ([, box]) =>
        box.left < 0 || box.top < 0 || box.right > width || box.bottom > height,
    )
    .map(([name]) => name);
