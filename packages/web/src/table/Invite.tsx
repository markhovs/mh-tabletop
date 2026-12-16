import { Button } from '@mh-tabletop/ui';
import { useState } from 'react';

/** "ABCD2345" → "ABCD 2345", easier to read out loud. */
const spaced = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** Sharing the table: the phone's share sheet, or a copied link, and the code itself. */
export function Invite({ code, title }: { code: string; title: string }) {
  const [copied, setCopied] = useState(false);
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
    await navigator.clipboard.writeText(url);
    setCopied(true);
  };

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col">
        <span className="text-xs text-ink-muted">Table code</span>
        <span className="font-display text-xl font-bold tracking-[0.15em]">
          {spaced(code)}
        </span>
      </div>
      <div className="flex flex-col items-end gap-1">
        <Button onClick={() => void invite()}>Invite</Button>
        {/* Inline, not a toast: the invite often sits in a sheet, above every toast. */}
        <p aria-live="polite" className="min-h-4 text-xs text-ink-muted">
          {copied ? 'Link copied' : ''}
        </p>
      </div>
    </div>
  );
}
