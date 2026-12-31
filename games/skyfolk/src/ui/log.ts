import type { LogEntry } from '@mh-tabletop/ui';

import { capital, type NameOf, told } from '../content/words';
import type { SkyfolkView } from '../types';

/** What happened so far, in words. */
export const history = (
  { happened, total, roosts }: SkyfolkView,
  nameOf: NameOf,
): LogEntry[] =>
  happened.flatMap((what, i) =>
    told(what, nameOf, roosts !== undefined).map(({ by, text }, line) => ({
      id: `${total - happened.length + i}.${line}`,
      ...(by === null ? { text: capital(text) } : { seatId: by, text }),
    })),
  );
