import { owlFor, type RoomView } from '@mh-tabletop/platform';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { expect } from 'vitest';

import type { GameEntry } from '../games';
import { TableShell } from '../table/TableShell';
import { renderWithRouter } from './router';

const NAMES = [
  'Ana',
  'Bartholomew',
  'Cleo',
  'Dev',
  'Eve',
  'Finn',
  'Gus',
  'Hana',
  'Ivo',
  'June',
];

/** As many seats as asked for, everyone at the table, each owl in a colour of its own. */
export function crowd(players: number) {
  if (players > NAMES.length) throw new Error(`there are ${NAMES.length} names`);
  return NAMES.slice(0, players).map((name, i) => ({
    id: `seat_${name.toLowerCase()}`,
    name,
    owl: { ...owlFor(`seat_${name.toLowerCase()}`), colour: i },
    connected: true,
    ready: true,
    open: false,
  }));
}

/** A whole table as the page shows it, with nothing going on but the game. */
function QuietTable({
  entry,
  view,
  act = () => {},
}: {
  entry: GameEntry;
  view: RoomView<unknown>;
  act?(intent: unknown): void;
}) {
  return (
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
        act: (intent) => {
          act(intent);
          return true;
        },
        send: () => true,
        timeLeft: (deadline) => Math.max(0, deadline - Date.now()),
        readChat: () => {},
        connect: () => {},
        claim: () => {},
      }}
    />
  );
}

export const renderTable = (entry: GameEntry, view: RoomView<unknown>) =>
  renderWithRouter(<QuietTable entry={entry} view={view} />);

/** A game as one player sees it, whose moves are carried out on the spot. */
export interface Played<S> {
  start: S;
  view(state: S): RoomView<unknown>;
  move(state: S, intent: unknown): S;
}

function PlayedTable<S>({
  entry,
  game,
  onReady,
}: {
  entry: GameEntry;
  game: Played<S>;
  onReady(change: (how: (state: S) => S) => void): void;
}) {
  const [state, setState] = useState(game.start);
  useEffect(() => onReady(setState), [onReady]);
  return (
    <QuietTable
      entry={entry}
      view={game.view(state)}
      act={(intent) => setState(game.move(state, intent))}
    />
  );
}

/** With `others`, someone else at the table makes a move. */
export async function playTable<S>(entry: GameEntry, game: Played<S>) {
  let change = (_: (state: S) => S) => {};
  const onReady = (how: typeof change) => {
    change = how;
  };
  const { screen } = await renderWithRouter(
    <PlayedTable entry={entry} game={game} onReady={onReady} />,
  );
  return { screen, others: (how: (state: S) => S) => flushSync(() => change(how)) };
}

const frame = () => new Promise((done) => requestAnimationFrame(done));

/** A ghost floats for as long as it is there, and a torch burns. */
const isGhost = (effect: AnimationEffect | null) =>
  effect instanceof KeyframeEffect &&
  effect.target?.closest('[data-ghost], [data-ambient]') != null;

/**
 * Once nothing moves any more. What is on its way is sent straight to where it
 * ends, as if the seconds had passed; what never ends is waited out, but for
 * ghosts and what only makes the mood.
 */
export const settled = async () => {
  await frame();
  await expect
    .poll(async () => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getComputedTiming().endTime !== Infinity)
          animation.finish();
      }
      // What ended may start the next thing.
      await frame();
      return document.getAnimations().filter(({ effect }) => !isGhost(effect)).length;
    })
    .toBe(0);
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
