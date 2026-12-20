import { shootout } from '@mh-tabletop/game-shootout';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { gameEntry } from '../games';
import { clashes, crowd, renderTable, settled } from '../test/crowd';
import { playingView } from '../test/fixtures';

const found = gameEntry('shootout');
if (found === undefined) throw new Error('the game is registered');
const entry = found;

/** At most one weapon and one of each other card can lie in front of someone. */
const LAID = ['range5-0', 'barrel-0', 'mustang-0', 'scope-0', 'jail-0', 'dynamite-0'];

/** A game in which everyone has `laid` cards in front of them, seen by the first player. */
function busy(players: number, laid: number) {
  const seats = crowd(players);
  const ids = seats.map((seat) => seat.id);
  const state = shootout.create(ids, 'crowded', {});
  for (const person of Object.values(state.people)) person.table = LAID.slice(0, laid);
  state.discard = ['beer-2'];
  return playingView({
    gameId: 'shootout',
    seats,
    players: ids,
    turn: {
      activeSeatIds: [state.turn.player],
      deadline: Date.now() + 40_000,
      seconds: 60,
    },
    game: shootout.viewFor(state, 'seat_ana'),
  });
}

afterEach(() => page.viewport(414, 896));

describe('a busy shootout', () => {
  for (const [width, height] of [
    [390, 844],
    [390, 664],
    [360, 640],
    [844, 390],
    [740, 340],
    [820, 1180],
    [1180, 820],
    [1600, 900],
  ] as const) {
    for (const [players, laid] of [
      [4, 0],
      [4, 6],
      [5, 3],
      [6, 3],
      [7, 1],
      [7, 6],
    ] as const) {
      it(`has room for ${players} with ${laid} cards each at ${width}×${height}`, async () => {
        await page.viewport(width, height);
        const { screen } = await renderTable(entry, busy(players, laid));
        const hand = screen.getByRole('group', { name: 'Your hand' });
        await expect.element(hand).toBeVisible();
        await document.fonts.ready;
        await settled();
        const rect = (el: Element) => el.getBoundingClientRect();
        const laidCards = [...document.querySelectorAll('[aria-label^="In front of"]')];
        expect(laidCards).toHaveLength(laid === 0 ? 0 : players);
        const button = (name: string | RegExp) =>
          rect(screen.getByRole('button', { name }).element());
        const things: [string, DOMRect][] = [
          ...[...document.querySelectorAll('[data-seat-anchor]')].map(
            (el): [string, DOMRect] => [
              el.getAttribute('data-seat-anchor') ?? '',
              rect(el),
            ],
          ),
          ...laidCards.flatMap((list) => {
            const boxes = [...list.children].map(rect);
            const left = Math.min(...boxes.map((b) => b.left));
            const right = Math.max(...boxes.map((b) => b.right));
            const { top, height: tall } = rect(list.children[0] ?? list);
            const name = list.getAttribute('aria-label') ?? '';
            return [
              [name, new DOMRect(left, top, right - left, tall)] as [string, DOMRect],
            ];
          }),
          ['the deck', rect(screen.getByRole('region', { name: 'Deck' }).element())],
          [
            'the discards',
            rect(screen.getByRole('region', { name: 'Discard pile' }).element()),
          ],
          ['the hand', rect(hand.element())],
          ['End turn', button('End turn')],
          ['Menu', button('Menu')],
          ['Chat', button('Chat')],
          ['Log', button('Log')],
        ];
        expect(clashes(things)).toEqual([]);
        const outside = things.filter(
          ([, box]) =>
            box.left < 0 || box.top < 0 || box.right > width || box.bottom > height,
        );
        expect(outside.map(([name]) => name)).toEqual([]);
      });
    }
  }
});
