import type { ReactNode } from 'react';
import { expect } from 'vitest';
import { cleanup, render } from 'vitest-browser-react';

import { MotionProvider } from '../primitives/MotionProvider';

const wrap = (ui: ReactNode) => <MotionProvider>{ui}</MotionProvider>;

export const frame = () => new Promise((done) => requestAnimationFrame(done));

/** Clears the last test's cards and lets a frame pass, or they would fly into this one's. */
export async function clearTable() {
  await cleanup();
  await frame();
}

/**
 * Once everything that moves has arrived. Dealing starts a frame after the cards
 * are there. What is on its way is sent straight to where it ends, as if the
 * seconds had passed; what never ends is waited out.
 */
export async function settled() {
  await frame();
  await frame();
  await expect
    .poll(async () => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getComputedTiming().endTime !== Infinity)
          animation.finish();
      }
      // What ended may start the next thing.
      await frame();
      return document.getAnimations().length;
    })
    .toBe(0);
}

/** Renders `ui` the way the app does: inside the motion provider. Rerenders keep the wrapper. */
export async function renderUi(ui: ReactNode) {
  const screen = await render(wrap(ui));
  return { ...screen, rerender: (next: ReactNode) => screen.rerender(wrap(next)) };
}
