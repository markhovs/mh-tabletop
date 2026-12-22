import { shootout } from '@mh-tabletop/game-shootout';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { crowd, renderTable, settled } from '../test/crowd';
import { busy, entry, LAID, SCREENS, seenByAna } from '../test/shootout-room';

afterEach(() => page.viewport(414, 896));

/** How much of a box shows beside another that lies over it. */
const clear = (box: DOMRect, over: DOMRect) => {
  const x = Math.min(box.right, over.right) - Math.max(box.left, over.left);
  const y = Math.min(box.bottom, over.bottom) - Math.max(box.top, over.top);
  return 1 - (Math.max(0, x) * Math.max(0, y)) / (box.width * box.height);
};

describe('aiming at a full table', () => {
  for (const [width, height] of SCREENS) {
    it(`leaves everyone to be chosen at ${width}×${height}`, async () => {
      await page.viewport(width, height);
      const ids = crowd(7).map((seat) => seat.id);
      const state = shootout.create(ids, 'crowded', {});
      for (const person of Object.values(state.people)) person.table = LAID.slice(1);
      const [me = ''] = ids;
      // The longest thing that is said about a card with a target.
      Object.assign(state.people[me] ?? {}, { hand: ['duel-0', 'shot-0', 'beer-0'] });
      state.steps = [{ t: 'play', player: me }];
      const { screen } = await renderTable(entry, seenByAna(state, ids));
      const duel = screen.getByRole('button', { name: 'Duel, Q♦' });
      await expect.element(duel).toBeVisible();
      await document.fonts.ready;
      await settled();
      await duel.click();
      const bill = screen.getByRole('region', { name: 'Duel' });
      await expect.element(bill).toBeVisible();
      await settled();
      const over = bill.element().getBoundingClientRect();
      expect(over.top).toBeGreaterThanOrEqual(0);
      expect(over.right).toBeLessThanOrEqual(width);
      const posters = screen.getByRole('button', { name: /^Choose / }).elements();
      expect(posters).toHaveLength(6);
      for (const poster of posters) {
        const name = poster.getAttribute('aria-label') ?? '';
        expect(clear(poster.getBoundingClientRect(), over), name).toBeGreaterThan(0.8);
      }
      // What can be read is not cut off.
      for (const line of bill.element().querySelectorAll('h3, p')) {
        expect(line.scrollWidth, line.textContent).toBeLessThanOrEqual(line.clientWidth);
      }
    });
  }
});

describe('the end of a full game', () => {
  it('keeps the score and the way on in sight on a wide screen', async () => {
    await page.viewport(1600, 900);
    const seats = crowd(7);
    const ids = seats.map((seat) => seat.id);
    const state = shootout.create(ids, 'crowded', {});
    state.won = { side: 'outlaws', players: ids.slice(1, 3) };
    const sides = ['law', 'outlaws', 'outlaws', 'renegade', 'law', 'outlaws'];
    const { screen } = await renderTable(entry, {
      ...seenByAna(state, ids),
      phase: 'finished',
      turn: null,
      result: { winners: ids.slice(1, 3) },
      scores: sides.map((side, i) => ({
        number: i + 1,
        players: seats.map(({ id, name }) => ({ id, name })),
        winners: ids.filter((_, j) => (i + j) % 3 === 0),
        summary: { side, sheriff: ids[i % 4] },
      })),
    });
    const rematch = screen.getByRole('button', { name: 'Rematch' });
    await expect.element(rematch).toBeVisible();
    await expect
      .element(screen.getByRole('table', { name: 'Score at this table' }))
      .toBeVisible();
    await document.fonts.ready;
    await settled();
    for (let box = rematch.element().parentElement; box; box = box.parentElement) {
      expect(box.scrollHeight, 'nothing to scroll').toBeLessThanOrEqual(box.clientHeight);
      if (getComputedStyle(box).overflowY === 'auto') break;
    }
  });

  for (const [width, height] of SCREENS) {
    it(`shows everyone and the way on at a glance at ${width}×${height}`, async () => {
      await page.viewport(width, height);
      const ids = crowd(7).map((seat) => seat.id);
      const state = shootout.create(ids, 'crowded', {});
      state.won = { side: 'renegade', players: ids.slice(0, 1) };
      const { screen } = await renderTable(entry, {
        ...seenByAna(state, ids),
        phase: 'finished',
        result: { winners: ids.slice(0, 1) },
      });
      const rematch = screen.getByRole('button', { name: 'Rematch' });
      await expect.element(rematch).toBeVisible();
      await document.fonts.ready;
      await settled();
      for (let box = rematch.element().parentElement; box; box = box.parentElement) {
        expect(box.scrollHeight, 'nothing to scroll').toBeLessThanOrEqual(
          box.clientHeight,
        );
        if (getComputedStyle(box).overflowY === 'auto') break;
      }
      const people = screen.getByRole('list', { name: 'Who was who' });
      for (const person of people.getByRole('listitem').elements()) {
        const card = person.getBoundingClientRect();
        for (const text of person.querySelectorAll('span:not(.sr-only)')) {
          const range = document.createRange();
          range.selectNodeContents(text);
          const { left, right } = range.getBoundingClientRect();
          expect(left, text.textContent).toBeGreaterThanOrEqual(card.left);
          expect(right, text.textContent).toBeLessThanOrEqual(card.right);
        }
      }
    });
  }
});

/** Between the game's name and the mute button: the pill's padding, a gap, and room to spare. */
const AROUND_THE_NAME = 12 + 8;
const TO_SPARE = 8;

describe('the top bar', () => {
  for (const width of [320, 360, 375, 390]) {
    it(`keeps the game’s whole name beside the sound and the menu at ${width} px`, async () => {
      await page.viewport(width, 640);
      await renderTable(entry, busy(4, 0));
      const heading = page.getByRole('heading', { level: 1 });
      await expect.element(heading).toHaveTextContent('Shootout');
      const title = heading.element();
      expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
      // Fonts are drawn a pixel wider or narrower here and there: it fits with room to spare.
      const mute = page.getByRole('button', { name: 'Mute sound' }).element();
      const room =
        mute.getBoundingClientRect().left - title.getBoundingClientRect().right;
      expect(room).toBeGreaterThanOrEqual(AROUND_THE_NAME + TO_SPARE);
    });
  }
});
