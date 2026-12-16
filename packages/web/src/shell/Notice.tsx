import type { ReactNode } from 'react';

/** A full-screen message with what to do next. */
export function Notice({
  title,
  children,
  actions,
}: {
  title: string;
  children?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="flex max-w-sm flex-col items-center gap-4">
        <h1 className="font-display text-3xl font-extrabold">{title}</h1>
        {children !== undefined ? <div className="text-ink-muted">{children}</div> : null}
        <div className="flex flex-wrap justify-center gap-3">{actions}</div>
      </div>
    </main>
  );
}
