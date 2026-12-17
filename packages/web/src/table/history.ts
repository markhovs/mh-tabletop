import type { LogEntry } from '@mh-tabletop/ui';
import { useState } from 'react';

/** For each of the platform's entries: the game's newest entry when it appeared, if any. */
type Anchors = Readonly<Record<string, string | null>>;

/**
 * The platform's lines ("Ben left") among the game's ("Ana played a 7"), in
 * the order they happened. A platform line goes right after the game's line
 * it followed. If that one is gone, because the game keeps only its newest or
 * a new game began, everything left came later.
 */
export function mergeHistory(
  platform: readonly LogEntry[],
  game: readonly LogEntry[],
  anchors: Anchors,
): LogEntry[] {
  const merged = [...game];
  // Newest first: none of the platform's lines may end up after a later one.
  let limit = game.length;
  for (const entry of platform.toReversed()) {
    const after = anchors[entry.id] ?? null;
    const at = after === null ? 0 : game.findIndex((line) => line.id === after) + 1;
    limit = Math.min(limit, at);
    merged.splice(limit, 0, entry);
  }
  return merged;
}

/** Keeps track of when each of the platform's lines appeared, and merges the two logs. */
export function useHistory(
  platform: readonly LogEntry[],
  game: readonly LogEntry[],
): LogEntry[] {
  // What happened before this table was on screen comes first.
  const [anchors, setAnchors] = useState<Anchors>(() =>
    Object.fromEntries(platform.map((entry) => [entry.id, null])),
  );
  const fresh = platform.filter((entry) => !(entry.id in anchors));
  if (fresh.length > 0) {
    const newest = game.at(-1)?.id ?? null;
    setAnchors({
      ...anchors,
      ...Object.fromEntries(fresh.map((entry) => [entry.id, newest])),
    });
  }
  return mergeHistory(platform, game, anchors);
}
