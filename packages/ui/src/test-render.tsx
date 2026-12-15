import type { ReactNode } from 'react';
import { render } from 'vitest-browser-react';

import { MotionProvider } from './primitives/MotionProvider';

/** Renders `ui` the way the app does: inside the motion provider. */
export const renderUi = (ui: ReactNode) => render(<MotionProvider>{ui}</MotionProvider>);
