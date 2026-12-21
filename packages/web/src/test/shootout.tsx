import { shootout } from '@mh-tabletop/game-shootout';
import { does, type TestSeat, table } from '@mh-tabletop/game-shootout/testing';
import { owlFor } from '@mh-tabletop/platform';
import { expect } from 'vitest';
import { page } from 'vitest/browser';

import { gameEntry } from '../games';
import { playTable, settled } from './crowd';
import { playingView } from './fixtures';

const found = gameEntry('shootout');
if (found === undefined) throw new Error('the game is registered');
const entry = found;

export type State = ReturnType<typeof table>;
const NAMES = { ana: 'Ana', ben: 'Ben', cy: 'Cy', dana: 'Dana' } as const;

/** Four at the table, Ana first, who is also the sheriff. */
export const four = (
  seats: Partial<Record<keyof typeof NAMES, TestSeat>>,
  more: Parameters<typeof table>[1] = {},
) => table({ ana: {}, ben: {}, cy: {}, dana: {}, ...seats }, more);

/** The real page for `you`, with the real rules behind it. */
export async function play(
  start: State,
  you: keyof typeof NAMES | null = 'ana',
  [width, height]: readonly [number, number] = [390, 664],
  { settle = true } = {},
) {
  await page.viewport(width, height);
  const sent: unknown[] = [];
  const { screen, others } = await playTable(entry, {
    start,
    view: (state: State) =>
      playingView({
        gameId: 'shootout',
        phase: state.won === null ? 'playing' : 'finished',
        result: shootout.result(state),
        you,
        watcher: you === null ? 'watcher' : null,
        seats: Object.entries(NAMES).map(([id, name]) => ({
          id,
          name,
          owl: owlFor(id),
          connected: true,
          ready: true,
          open: false,
        })),
        players: Object.keys(NAMES),
        hostSeatId: 'ana',
        turn: {
          activeSeatIds: [...shootout.activePlayers(state)],
          deadline: null,
          seconds: null,
        },
        game: shootout.viewFor(state, you),
      }),
    move: (state: State, intent) => {
      sent.push(intent);
      return does(state, you ?? '', intent as Parameters<typeof does>[2]);
    },
  });
  await expect.element(screen.getByRole('region', { name: 'Deck' })).toBeVisible();
  await document.fonts.ready;
  if (settle) await settled();
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const card = (name: string) =>
    screen
      .getByRole('group', { name: 'Your hand' })
      .getByRole('button', { name: `${name},`, exact: false });
  const tap = async (it: ReturnType<typeof button>) => {
    await it.click();
    await settled();
  };
  return { screen, others, sent, button, card, tap };
}
