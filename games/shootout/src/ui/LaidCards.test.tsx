import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';

import { LaidCards } from './LaidCards';

afterEach(cleanup);

const NAMES = ['Long Rifle', 'Barrel', 'Mustang', 'Scope', 'Jail', 'Dynamite'];
const laid = ['range5-0', 'barrel-0', 'mustang-0', 'scope-0', 'jail-0', 'dynamite-0'];

/** Six cards in front of Ben, as on a phone: each is 33 px wide, in a place of 84 px. */
async function six(x = 150) {
  const screen = await render(
    <div style={{ position: 'relative', width: 390, height: 400 }}>
      <LaidCards
        player="ben"
        arriving={new Set()}
        label="In front of Ben"
        laid={laid}
        box={{ x, y: 200, width: 84, height: 46 }}
        width={33}
        stageWidth={390}
      />
    </div>,
  );
  const list = screen.getByRole('list', { name: 'In front of Ben' });
  const cards = () => [...list.element().querySelectorAll('li:not([aria-hidden])')];
  const feel = list.element().querySelector('li[aria-hidden]');
  if (feel === null) throw new Error('nothing to point at');
  /** The mouse or a finger on the part of the row that card `i` has. */
  const point = (type: string, i: number, pointerType = 'mouse') => {
    const { left, width, top } = feel.getBoundingClientRect();
    feel.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerType,
        pointerId: 1,
        isPrimary: true,
        clientX: left + (width * (i + 0.5)) / 6,
        clientY: top + 10,
      }),
    );
  };
  const widths = () => cards().map((card) => card.getBoundingClientRect().width);
  const still = () => expect.poll(() => document.getAnimations().length).toBe(0);
  return { screen, cards, point, widths, still };
}

describe('the cards in front of someone', () => {
  it('have their names, for a screen reader', async () => {
    const { cards } = await six();
    expect(cards().map((card) => card.querySelector('.sr-only')?.textContent)).toEqual(
      NAMES,
    );
  });

  it('spread as the mouse moves along them, and show the one it is on', async () => {
    const { cards, point, widths, still } = await six();
    for (const i of [0, 3, 5]) {
      point('pointermove', i);
      await expect.poll(() => widths()[i]).toBeGreaterThan(75);
      await still();
      expect(widths().indexOf(Math.max(...widths()))).toBe(i);
      // Nothing covers anything any more.
      const boxes = cards().map((card) => card.getBoundingClientRect());
      for (const [k, box] of boxes.entries()) {
        expect(box.left).toBeGreaterThanOrEqual((boxes[k - 1]?.right ?? 0) - 0.5);
      }
    }
  });

  it('lie down again when the mouse leaves', async () => {
    const { point, widths } = await six();
    point('pointermove', 2);
    await expect.poll(() => widths()[2]).toBeGreaterThan(75);
    // React hears of a pointer leaving by where it went.
    point('pointerout', 2);
    await expect.poll(() => Math.max(...widths())).toBe(33);
  });

  it('do the same under a finger that slides along them, until it is lifted', async () => {
    const { point, widths } = await six();
    // A finger that only passes by opens nothing.
    point('pointermove', 1, 'touch');
    point('pointerdown', 1, 'touch');
    await expect.poll(() => widths()[1]).toBeGreaterThan(75);
    point('pointermove', 4, 'touch');
    await expect.poll(() => widths()[4]).toBeGreaterThan(75);
    point('pointerup', 4, 'touch');
    await expect.poll(() => Math.max(...widths())).toBe(33);
  });

  it('stay on the screen at its edges', async () => {
    const { cards, point, still } = await six(304);
    point('pointermove', 5);
    await expect
      .poll(() => cards()[5]?.getBoundingClientRect().width ?? 0)
      .toBeGreaterThan(75);
    await still();
    const stage = cards()[0]?.closest('div')?.getBoundingClientRect();
    expect(cards()[5]?.getBoundingClientRect().right ?? 999).toBeLessThanOrEqual(
      stage?.right ?? 0,
    );
  });
});
