import { MotionProvider, useSoundUnlock } from '@mh-tabletop/ui';
import type { ReactNode } from 'react';

import { useKeyboardInset } from './keyboard';

/** What every screen sits inside: lazily loaded motion, room for the keyboard, and sound from the first tap. */
export function AppProviders({ children }: { children: ReactNode }) {
  useKeyboardInset();
  useSoundUnlock();
  return <MotionProvider>{children}</MotionProvider>;
}
