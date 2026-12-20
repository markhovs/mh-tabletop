import type { RoomView } from '@mh-tabletop/platform';
import { expect } from 'vitest';

import type { GameEntry } from '../games';
import { TableShell } from '../table/TableShell';
import { renderWithRouter } from './router';

const NAMES = ['Ana', 'Bartholomew', 'Cleo', 'Dev', 'Eve', 'Finn', 'Gus', 'Hana'];

/** As many seats as asked for, everyone at the table. */
export const crowd = (players: number) =>
  NAMES.slice(0, players).map((name) => ({
    id: `seat_${name.toLowerCase()}`,
    name,
    connected: true,
    ready: true,
    open: false,
  }));

/** A whole table as the page shows it, with nothing going on but the game. */
export const renderTable = (entry: GameEntry, view: RoomView<unknown>) =>
  renderWithRouter(
    <TableShell
      entry={entry}
      view={view}
      snapshot={{
        status: { kind: 'open' },
        view: null,
        chat: [],
        refusal: null,
        pending: null,
        clockOffset: 0,
        outdated: false,
        chatSeenAt: 0,
        disconnectedSince: null,
        synced: true,
        claiming: null,
        watching: false,
        waiting: null,
      }}
      client={{
        act: () => true,
        send: () => true,
        timeLeft: (deadline) => Math.max(0, deadline - Date.now()),
        readChat: () => {},
        connect: () => {},
        claim: () => {},
      }}
    />,
  );

/** Once nothing moves any more. */
export const settled = async () => {
  await new Promise((done) => requestAnimationFrame(done));
  await expect.poll(() => document.getAnimations().length).toBe(0);
};

const overlap = (a: DOMRect, b: DOMRect) => {
  const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return x > 1 && y > 1;
};

/** Every two of these things that cover each other, by name. */
export const clashes = (things: readonly (readonly [string, DOMRect])[]) =>
  things.flatMap(([a, boxA], i) =>
    things
      .slice(i + 1)
      .filter(([, boxB]) => overlap(boxA, boxB))
      .map(([b]) => `${a} × ${b}`),
  );
