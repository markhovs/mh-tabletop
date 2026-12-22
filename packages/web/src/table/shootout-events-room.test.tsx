import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { clashes, renderTable, settled } from '../test/crowd';
import { busy, entry, outside, placed, SCREENS } from '../test/shootout-room';

afterEach(() => page.viewport(414, 896));

/** Where the event lies, and the sign with its name. */
const board = (): [string, DOMRect][] =>
  [...document.querySelectorAll('[data-board]')].map((el) => [
    el.getAttribute('data-board') ?? '',
    el.getBoundingClientRect(),
  ]);

describe('a busy shootout with events', () => {
  for (const [width, height] of SCREENS) {
    for (const [players, laid, watched] of [
      [3, 6, false],
      [4, 0, false],
      [5, 3, false],
      [6, 3, false],
      [7, 6, false],
      [8, 6, false],
      [8, 6, true],
    ] as const) {
      const who = watched ? 'watched' : 'played';
      it(`has room for ${players} with ${laid} cards each, ${who}, at ${width}×${height}`, async () => {
        await page.viewport(width, height);
        const view = busy(players, laid, { watched, event: 'back-from-grave' });
        const { screen } = await renderTable(entry, view);
        const name = screen.getByRole('button', { name: /^Back from the Grave/ });
        await expect.element(name).toBeVisible();
        await document.fonts.ready;
        await settled();
        const everything = [...placed(), ...board()];
        const found = clashes(everything);
        // On a phone on its side, the sign hangs over the piles' upper edge.
        const allowed =
          height < 480
            ? /the sign.*(the event|Deck|Discard)|(the event|Deck|Discard).*the sign/
            : /^$/;
        expect(found.filter((clash) => !allowed.test(String(clash)))).toEqual([]);
        expect(outside(everything, width, height)).toEqual([]);
        // The name is all there.
        const sign = document.querySelector('[data-board="the sign"]');
        expect(sign?.scrollWidth).toBeLessThanOrEqual((sign?.clientWidth ?? 0) + 1);
        expect(sign?.scrollHeight).toBeLessThanOrEqual((sign?.clientHeight ?? 0) + 1);
      });
    }
  }
});
