import { useEffect, useState } from 'react';

const GRACE_MS = 2_000;

/** "Reconnecting…", once the connection has been down for more than two seconds. */
export function ConnectionBanner({ since }: { since: number | null }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (since === null) {
      setLate(false);
      return;
    }
    const wait = since + GRACE_MS - Date.now();
    setLate(wait <= 0);
    if (wait <= 0) return;
    const timer = setTimeout(() => setLate(true), wait);
    return () => clearTimeout(timer);
  }, [since]);
  if (!late) return null;
  return (
    <p className="rounded-full bg-black/60 px-3 py-1 text-sm text-ink" role="status">
      Reconnecting…
    </p>
  );
}
