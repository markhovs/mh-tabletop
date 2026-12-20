import { Button } from '@mh-tabletop/ui';
import { useEffect, useRef, useState } from 'react';

import { spacedCode } from './code';

/** Sharing the table: the phone's share sheet, or a copied link, and the code itself. */
export function Invite({
  code,
  title,
  password = false,
}: {
  code: string;
  title: string;
  /** The table has a password, which the link leaves out. */
  password?: boolean;
}) {
  // 'manual': the page can neither share nor copy (no secure context, some in-app browsers).
  const [result, setResult] = useState<'none' | 'copied' | 'manual'>('none');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (result !== 'manual') return;
    field.current?.focus();
    field.current?.select();
  }, [result]);
  const url = `${location.origin}/play#${code}`;

  const invite = async () => {
    const data = { title: `${title} on OwlGames`, url };
    if (typeof navigator.share === 'function' && navigator.canShare?.(data) !== false) {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        // Closing the share sheet is not a failure; anything else falls back to copying.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setResult('copied');
    } catch {
      setResult('manual');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-xs text-ink-muted">Table code</span>
          <span className="select-text font-display text-xl font-bold tracking-[0.15em]">
            {spacedCode(code)}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Button onClick={() => void invite()}>Invite</Button>
          {/* Inline, right by the button that was pressed. */}
          <p aria-live="polite" className="min-h-4 text-xs text-ink-muted">
            {result === 'copied' ? 'Link copied' : ''}
          </p>
        </div>
      </div>
      {password ? (
        <p className="text-sm text-ink-muted">Friends also need the table password.</p>
      ) : null}
      {result === 'manual' ? (
        <input
          ref={field}
          aria-label="Invite link"
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
          className="min-h-11 w-full rounded-xl border border-ink/20 bg-black/25 px-3 text-sm text-ink focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
        />
      ) : null}
    </div>
  );
}
