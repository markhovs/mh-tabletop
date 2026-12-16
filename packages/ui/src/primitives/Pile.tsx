import type { ReactNode } from 'react';

/** A stack on the table: a discard pile, a deck, a trick. */
export function Pile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="relative grid place-items-center gap-1">
      {children}
    </section>
  );
}
