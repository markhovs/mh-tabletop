import { MotionProvider } from '@mh-tabletop/ui';
import type { ReactNode } from 'react';

import { useKeyboardInset } from './keyboard';

/** What every screen sits inside: lazily loaded motion, and room for the keyboard. */
export function AppProviders({ children }: { children: ReactNode }) {
  useKeyboardInset();
  return <MotionProvider>{children}</MotionProvider>;
}
