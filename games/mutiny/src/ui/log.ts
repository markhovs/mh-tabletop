import type { LogEntry } from '@mh-tabletop/ui';

import { history as said } from '../content/words';
import type { Happening, MutinyView } from '../types';

/** Who did something and what, or `null` for what another line says already. */
function told(
  what: Happening,
  nameOf: (seatId: string) => string,
): [seatId: string, text: string] | null {
  switch (what.type) {
    case 'act':
      return [what.by, said.act(what.act, what.at === null ? null : nameOf(what.at))];
    case 'challenge':
      return [what.by, said.challenge(nameOf(what.of))];
    case 'proof':
      return [what.of, said.proof(what.who, what.shown)];
    case 'refund':
      return [what.to, said.refund(what.cells)];
    case 'block':
      return [what.by, said.block(what.who)];
    case 'gain':
      return [what.to, said.gain(what.cells)];
    case 'stolen':
      return [what.by, said.stolen(what.cells, nameOf(what.from))];
    case 'exchanged':
      return [what.by, said.exchanged];
    case 'lost':
      return [what.of, said.lost(what.who, what.why)];
    case 'out':
      return [what.who, said.out];
    case 'won':
      return [what.by, said.won];
    case 'dealt':
    case 'blocked':
    case 'draw':
      return null;
  }
}

/** What happened so far, in words. */
export const history = (
  { happened }: MutinyView,
  nameOf: (seatId: string) => string,
): LogEntry[] =>
  happened.flatMap((what, i) => {
    const line = told(what, nameOf);
    return line === null ? [] : [{ id: `${i}`, seatId: line[0], text: line[1] }];
  });
