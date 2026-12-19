import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { gameEntry } from '../games';
import { playingView } from '../test/fixtures';
import { renderWithRouter } from '../test/router';
import { TableShell } from './TableShell';

const found = gameEntry('sandbox');
if (found === undefined) throw new Error('the sandbox is registered');
const sandbox = found;

const NAMES = ['Ana', 'Bartholomew', 'Cleo', 'Dev', 'Eve', 'Finn', 'Gus', 'Hana'];

/** A sandbox game seen by Ana in which everyone has played a card. */
function busy(players: number) {
  const seats = NAMES.slice(0, players).map((name) => ({
    id: `seat_${name.toLowerCase()}`,
    name,
    connected: true,
    ready: true,
    open: false,
  }));
  const each = <T,>(value: (i: number) => T) =>
    Object.fromEntries(seats.map((seat, i) => [seat.id, value(i)]));
  return playingView({
    seats,
    // As many as may watch.
    watchers: Array.from({ length: 8 }, (_, i) => ({
      id: `watcher_${i}`,
      name: `Watcher ${i}`,
    })),
    turn: { activeSeatIds: ['seat_bartholomew'], deadline: null, seconds: null },
    game: {
      you: 'seat_ana',
      hand: ['c31', 'c32', 'c40'],
      handCounts: each(() => 3),
      played: each((i) => [`c${String(i + 10)}`]),
      scores: each(() => 10),
      deckCount: 8,
      round: 1,
      active: 'seat_bartholomew',
      winners: null,
      log: [],
    },
  });
}

const settled = async () => {
  await new Promise((done) => requestAnimationFrame(done));
  await expect.poll(() => document.getAnimations().length).toBe(0);
};

const overlap = (a: DOMRect, b: DOMRect) => {
  const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return x > 1 && y > 1;
};

afterEach(() => page.viewport(414, 896));

describe('a busy sandbox table', () => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [667, 375],
    [1180, 820],
    [1920, 1080],
    [3200, 1340],
  ] as const) {
    for (const players of [2, 3, 5, 8]) {
      it(`has room for ${players} at ${width}×${height}`, async () => {
        await page.viewport(width, height);
        const { screen } = await renderWithRouter(
          <TableShell
            entry={sandbox}
            view={busy(players)}
            snapshot={{
              status: { kind: 'open' },
              view: null,
              chat: [],
              refusal: null,
              pending: null,
              clockOffset: 0,
              outdated: false,
              chatSeenAt: 0,
              disconnectedSince: null,
              synced: true,
              claiming: null,
              watching: false,
              waiting: null,
            }}
            client={{
              act: () => true,
              send: () => true,
              timeLeft: () => 0,
              readChat: () => {},
              connect: () => {},
              claim: () => {},
            }}
          />,
        );
        await expect
          .element(screen.getByRole('region', { name: 'Played by you' }))
          .toBeVisible();
        await settled();
        const rect = (el: Element) => el.getBoundingClientRect();
        const things: [string, DOMRect][] = [
          ...[...document.querySelectorAll('[aria-label^="Played by"]')].map(
            (el): [string, DOMRect] => [el.getAttribute('aria-label') ?? '', rect(el)],
          ),
          // Each opponent: the avatar, the name and the line under it.
          ...screen
            .getByRole('list', { name: 'Seats' })
            .getByRole('listitem')
            .elements()
            .flatMap((seat) =>
              [...seat.children].map((part): [string, DOMRect] => {
                const range = document.createRange();
                range.selectNodeContents(part);
                return [
                  `${seat.textContent}: ${part.textContent}`,
                  range.getBoundingClientRect(),
                ];
              }),
            ),
          ['the deck', rect(screen.getByRole('region', { name: 'Deck' }).element())],
          [
            'the round',
            rect(screen.getByText('8 left').element().closest('p') ?? document.body),
          ],
          [
            'who watches',
            rect(screen.getByRole('button', { name: '8 watching' }).element()),
          ],
          ['Menu', rect(screen.getByRole('button', { name: 'Menu' }).element())],
          ['Chat', rect(screen.getByRole('button', { name: 'Chat' }).element())],
          ['Log', rect(screen.getByRole('button', { name: 'Log' }).element())],
          ['the hand', rect(screen.getByRole('group', { name: 'Your hand' }).element())],
        ];
        const clashes = things.flatMap(([a, boxA], i) =>
          things
            .slice(i + 1)
            .filter(([, boxB]) => overlap(boxA, boxB))
            .map(([b]) => `${a} × ${b}`),
        );
        expect(clashes).toEqual([]);
      });
    }
  }
});
