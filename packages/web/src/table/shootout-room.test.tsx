import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { clashes, renderTable, settled } from '../test/crowd';
import { busy, entry, IN_FRONT, outside, placed, SCREENS } from '../test/shootout-room';

afterEach(() => page.viewport(414, 896));

describe('a busy shootout', () => {
  for (const [width, height] of SCREENS) {
    for (const [players, laid] of [
      [3, 0],
      [3, 6],
      [4, 0],
      [4, 6],
      [5, 3],
      [6, 3],
      [7, 1],
      [7, 6],
      [8, 1],
      [8, 6],
    ] as const) {
      it(`has room for ${players} with ${laid} cards each at ${width}×${height}`, async () => {
        await page.viewport(width, height);
        const { screen } = await renderTable(entry, busy(players, laid));
        const hand = screen.getByRole('group', { name: 'Your hand' });
        await expect.element(hand).toBeVisible();
        await document.fonts.ready;
        await settled();
        const button = (name: string): [string, DOMRect] => [
          name,
          screen.getByRole('button', { name }).element().getBoundingClientRect(),
        ];
        expect(document.querySelectorAll(IN_FRONT)).toHaveLength(
          laid === 0 ? 0 : players,
        );
        const things: [string, DOMRect][] = [
          ...placed(),
          ['the hand', hand.element().getBoundingClientRect()],
          ...['End turn', 'Menu', 'Chat', 'Log'].map(button),
        ];
        // Everyone, what lies before them, the deck, the discards and the rest.
        expect(things).toHaveLength(players + (laid === 0 ? 0 : players) + 7);
        expect(clashes(things)).toEqual([]);
        expect(outside(things, width, height)).toEqual([]);
      });
    }
  }
});

describe('a full table, watched', () => {
  for (const [width, height] of SCREENS) {
    for (const laid of [1, 6]) {
      it(`has room for all 8 with ${laid} cards each at ${width}×${height}`, async () => {
        await page.viewport(width, height);
        const { screen } = await renderTable(entry, busy(8, laid, { watched: true }));
        await expect.element(screen.getByRole('region', { name: 'Deck' })).toBeVisible();
        await document.fonts.ready;
        await settled();
        const menu = screen.getByRole('button', { name: 'Menu' }).element();
        const things: [string, DOMRect][] = [
          ...placed(),
          ['Menu', menu.getBoundingClientRect()],
        ];
        // All 8, what lies before them, the deck, the discards and the menu.
        expect(things).toHaveLength(8 + 8 + 3);
        expect(clashes(things)).toEqual([]);
        expect(outside(things, width, height)).toEqual([]);
      });
    }
  }
});
