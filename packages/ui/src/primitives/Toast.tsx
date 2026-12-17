import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { FADE, SPRING, useReducedMotionSafe } from './motion';
import { type ToastMessage, ToastMessages } from './toasts';

interface ToastApi {
  show(text: string): void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Short messages that float up from the bottom and go away by themselves. */
export function ToastProvider({
  children,
  duration = 4_000,
}: {
  children: ReactNode;
  duration?: number;
}) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const calm = useReducedMotionSafe();
  const region = useRef<HTMLDivElement>(null);
  // Older browsers have no popovers; there, toasts show under an open sheet.
  useEffect(() => region.current?.showPopover?.(), []);
  const show = useCallback(
    (text: string) => {
      // Shown again, so it stacks above any sheet opened since.
      region.current?.hidePopover?.();
      region.current?.showPopover?.();
      const id = Date.now() + Math.random();
      setToasts((list) => [...list.slice(-2), { id, text }]);
      setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), duration);
    },
    [duration],
  );
  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext value={api}>
      <ToastMessages value={toasts}>{children}</ToastMessages>
      <div
        ref={region}
        popover="manual"
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-auto z-50 m-0 w-full overflow-visible border-0 bg-transparent p-0 bottom-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))] flex flex-col items-center gap-2 px-4"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <m.p
              key={toast.id}
              initial={calm ? { opacity: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={calm ? FADE : SPRING}
              className="rounded-xl bg-black/75 px-4 py-2.5 text-sm text-ink shadow-lg backdrop-blur"
            >
              {toast.text}
            </m.p>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}

export function useToasts(): ToastApi {
  const api = useContext(ToastContext);
  if (api === null) throw new Error('useToasts needs a ToastProvider above it.');
  return api;
}
