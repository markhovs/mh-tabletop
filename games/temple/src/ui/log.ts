import type { LogEntry } from '@mh-tabletop/ui';

import { ROUNDS } from '../content/setup';
import { history as said } from '../content/words';
import type { TempleView } from '../types';

/** What happened so far, in words. */
export function history(
  { opened, round }: TempleView,
  nameOf: (seatId: string) => string,
): LogEntry[] {
  const lines: LogEntry[] = [];
  let told = 1;
  const reach = (now: number) => {
    for (; told < now; told++) {
      const next = told + 1;
      lines.push({ id: `round-${next}`, text: said.round(next, ROUNDS[told] ?? 0) });
    }
  };
  for (const [i, { by, of, found, round: during }] of opened.entries()) {
    reach(during);
    lines.push({ id: `open-${i}`, seatId: by, text: said.opened(nameOf(of), found) });
  }
  reach(round);
  return lines;
}
