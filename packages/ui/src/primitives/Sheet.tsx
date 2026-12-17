import { type ReactNode, use, useEffect, useId, useLayoutEffect, useRef } from 'react';

import { ToastMessages } from './toasts';

export interface SheetProps {
  open: boolean;
  onClose(): void;
  title: string;
  /** A bottom sheet on phones, a side panel on wide screens. */
  side: 'bottom' | 'right';
  /** Scroll the content as a whole; false when the content scrolls a part of itself. */
  scroll?: boolean;
  children: ReactNode;
}

/**
 * A modal panel built on the native dialog: it traps focus, closes on Escape or
 * a tap beside it, and hands focus back to whatever opened it. To move from one
 * panel to the next, keep one sheet open and change its title and content.
 */
export function Sheet({
  open,
  onClose,
  title,
  side,
  scroll = true,
  children,
}: SheetProps) {
  if (!open) return null;
  return (
    <OpenSheet onClose={onClose} title={title} side={side} scroll={scroll}>
      {children}
    </OpenSheet>
  );
}

function OpenSheet({ onClose, title, side, scroll, children }: Omit<SheetProps, 'open'>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const toasts = use(ToastMessages);
  // Where the press began: a text selection dragged out of the sheet is no tap beside it.
  const pressed = useRef<EventTarget | null>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // Closed, not just removed: closing is what hands focus back.
    return () => element?.close();
  }, []);
  // New content under the same sheet: what had focus may be gone with the old.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the title names the content
  useEffect(() => {
    if (!dialog.current?.contains(document.activeElement)) dialog.current?.focus();
  }, [title]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the browser closes a dialog on Escape itself
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      tabIndex={-1}
      data-side={side}
      // Closed and opened again in one go is no closing (effects run twice in development).
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      onPointerDown={(event) => {
        pressed.current = event.target;
      }}
      // The dialog's own box is covered by its content, so a press on it is on the backdrop.
      onClick={(event) => {
        const { currentTarget } = event;
        if (event.target === currentTarget && pressed.current === currentTarget) {
          currentTarget.close();
        }
      }}
      className={[
        // Sheets often open from the table's click-through frame: always take input.
        'pointer-events-auto fixed m-0 max-w-none flex-col border-0 p-0 text-ink outline-none open:flex',
        'bg-felt-3 shadow-[0_-10px_40px_rgb(0_0_0/0.5)] backdrop:bg-black/45',
        side === 'bottom'
          ? 'inset-x-0 top-auto bottom-[var(--og-keyboard,0px)] max-h-[calc(85dvh-var(--og-keyboard,0px))] w-full rounded-t-3xl'
          : 'inset-y-0 right-0 left-auto h-dvh max-h-dvh w-[min(calc(var(--og-u)*26),100vw)] rounded-l-3xl',
      ].join(' ')}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-5 pt-4 pb-2">
        <h2 id={titleId} className="font-display text-lg font-bold">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="grid min-h-11 min-w-11 place-items-center rounded-full text-xl outline-none focus-visible:ring-4 focus-visible:ring-accent/60"
        >
          <span aria-hidden="true">×</span>
          <span className="sr-only">Close</span>
        </button>
      </div>
      <div
        className={[
          'flex min-h-0 flex-1 flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]',
          scroll ? 'overflow-y-auto' : '',
        ].join(' ')}
      >
        {children}
      </div>
      {/* Toasts show above the sheet but live outside it, where screen readers
          hear nothing while it is open: say them in here as well. */}
      <div role="status" className="sr-only">
        {toasts.map((toast) => (
          <p key={toast.id}>{toast.text}</p>
        ))}
      </div>
    </dialog>
  );
}
