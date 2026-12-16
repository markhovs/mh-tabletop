import type { ReactNode } from 'react';
import { render } from 'vitest-browser-react';

import { MotionProvider } from '../primitives/MotionProvider';

const wrap = (ui: ReactNode) => <MotionProvider>{ui}</MotionProvider>;

/** Renders `ui` the way the app does: inside the motion provider. Rerenders keep the wrapper. */
export async function renderUi(ui: ReactNode) {
  const screen = await render(wrap(ui));
  return { ...screen, rerender: (next: ReactNode) => screen.rerender(wrap(next)) };
}
