import { type ClientMessage, playerRange, type RoomView } from '@mh-tabletop/platform';
import {
  Button,
  cx,
  type GameUi,
  type LogEntry,
  Sheet,
  type TableSignals,
  useToasts,
} from '@mh-tabletop/ui';
import { themeStyle } from '@mh-tabletop/ui/theme';
import { CatchBoundary } from '@tanstack/react-router';
import { Fragment, Suspense, use, useEffect, useRef, useState } from 'react';

import type { GameEntry } from '../games';
import type { AwaySeat } from '../room/api';
import type { Entrant, RoomSnapshot } from '../room/client';
import { owlToStart } from '../shell/OwlPicker';
import { buzz } from './buzz';
import { Chat } from './Chat';
import { ConnectionBanner } from './ConnectionBanner';
import { ending, Finished } from './Finished';
import { forgetUi, loadUi } from './game-ui';
import { useHistory } from './history';
import { Log } from './Log';
import { describeEntry, nameIn } from './platform-log';
import { DrawnPlayer, drawnBy, railAcross, SeatAvatar, Seats } from './Seats';
import { nextGame, sitDown, watcherName } from './sit-down';
import { useStageMetrics } from './stage';
import { type Panel, TopBar } from './TopBar';
import { TimerSpace, TurnAnnouncer, TurnTimer } from './TurnTimer';
import { useTold } from './use-told';

/** What the shell needs from the room connection. */
export interface TableActions {
  act(intent: unknown): boolean;
  send(
    msg: Exclude<
      ClientMessage,
      { t: 'join' | 'rejoin' | 'claim' | 'watch' | 'intent' | 'signal' }
    >,
  ): boolean;
  readonly signals: TableSignals;
  readChat(): void;
  /** Sits down, for someone who watches. */
  connect(as: Entrant): void;
  /** Asks for a seat nobody sits in. */
  claim(seat: AwaySeat, as: Partial<Entrant>): void;
  timeLeft(deadline: number): number;
}

/** The frame every game is played in: top bar, seats, the game's stage, and the dock. */
export function TableShell({
  entry,
  view,
  snapshot,
  client,
  tableLog = [],
}: {
  entry: GameEntry;
  view: RoomView<unknown>;
  snapshot: RoomSnapshot;
  client: TableActions;
  /** Arrivals, departures, starts and results, from the platform. */
  tableLog?: readonly LogEntry[];
}) {
  const [attempt, setAttempt] = useState(0);
  return (
    // Fingers move cards, never the page. Pinch to zoom stays, and anything
    // that scrolls inside the table (chat, a game's own panel) still does.
    <div
      style={themeStyle(entry.theme)}
      className="felt og-frame h-dvh touch-pinch-zoom overflow-hidden text-ink"
    >
      {/* Everything on the table sizes from the frame's one unit. */}
      <div className="og-scale flex h-full flex-col">
        <CatchBoundary
          getResetKey={() => attempt}
          errorComponent={() => (
            <TableTrouble
              onRetry={() => {
                forgetUi(entry);
                setAttempt((n) => n + 1);
              }}
            />
          )}
        >
          <Suspense
            fallback={
              <div
                role="status"
                aria-label="Loading the table"
                className="flex-1 motion-safe:animate-pulse bg-black/10"
              />
            }
          >
            <LoadedTable
              entry={entry}
              view={view}
              snapshot={snapshot}
              client={client}
              tableLog={tableLog}
            />
          </Suspense>
        </CatchBoundary>
      </div>
    </div>
  );
}

/** The game's code failed to load, or its table broke. */
function TableTrouble({ onRetry }: { onRetry(): void }) {
  return (
    <div className="grid h-full flex-1 place-items-center p-6 text-center">
      <div className="flex flex-col items-center gap-4">
        <p className="font-display text-2xl font-bold">This game didn’t load.</p>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    </div>
  );
}

/** Waits for the game's table view, then shows it. */
function LoadedTable({ entry, ...rest }: Omit<Parameters<typeof Table>[0], 'ui'>) {
  return <Table ui={use(loadUi(entry))} entry={entry} {...rest} />;
}

/** Long enough for the last move to land and be seen, where a game doesn't say. */
const LAST_LOOK = 900;

/**
 * Whether to show the game's result: `after` ms from its end, or at once for a
 * game that was already over when it came on screen. `show` ends the wait of a
 * game that is `over`, even before the frame has told so (`finished`).
 */
function useResultShown(
  over: boolean,
  finished: boolean,
  gameNumber: number,
  after: number,
): [shown: boolean, show: () => void] {
  const [game, setGame] = useState(gameNumber);
  const [shown, setShown] = useState(finished);
  if (game !== gameNumber) {
    setGame(gameNumber);
    setShown(finished);
  }
  useEffect(() => {
    if (!finished || shown) return;
    const timer = setTimeout(() => setShown(true), after);
    return () => clearTimeout(timer);
  }, [finished, shown, after]);
  return [over && shown, () => over && setShown(true)];
}

/** What a watcher is told, by where they stand with the next game. */
const STANDING = {
  in: 'You’re in the next game',
  waiting: 'Waiting for a free seat',
  open: 'You’re watching',
};

/** Where a player has their seat: that you're watching, and the ways to play. */
function Watching({
  view,
  entry,
  connected,
  onClaim,
  onNext,
}: {
  view: RoomView<unknown>;
  entry: GameEntry;
  connected: boolean;
  onClaim(seat: AwaySeat, as: Partial<Entrant>): void;
  onNext(join: boolean): void;
}) {
  const name = watcherName(view);
  const next = nextGame(view, entry);
  const empty = view.phase === 'playing' ? view.seats.filter((s) => s.open) : [];
  return (
    <div className="pointer-events-auto col-start-2 row-start-2 flex min-w-0 flex-col items-center gap-2 pb-1">
      {name === undefined
        ? null
        : empty.map((seat) => (
            <Button
              key={seat.id}
              disabled={!connected}
              onClick={() =>
                onClaim(
                  { id: seat.id, name: seat.name, owl: seat.owl, open: true },
                  {
                    name,
                    owl: owlToStart(view.seats.filter((s) => !s.open).map((s) => s.owl)),
                  },
                )
              }
            >
              Take {seat.name}’s seat
            </Button>
          ))}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <p
          role="status"
          className="rounded-full bg-black/30 px-4 py-1.5 text-center text-sm font-semibold backdrop-blur-md"
        >
          {STANDING[next ?? 'open']}
        </p>
        {next !== null ? (
          <Button
            variant="quiet"
            className="text-sm"
            disabled={!connected}
            onClick={() => onNext(next === 'open')}
          >
            {next === 'open' ? 'Join the next game' : 'Cancel'}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Table({
  ui,
  entry,
  view,
  snapshot,
  client,
  tableLog,
}: {
  ui: GameUi<unknown, unknown>;
  entry: GameEntry;
  view: RoomView<unknown>;
  snapshot: RoomSnapshot;
  client: TableActions;
  tableLog: readonly LogEntry[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const { stage, insets, seats, layout } = useStageMetrics(root, stageRef);
  const { show } = useToasts();
  const { refusal } = snapshot;
  const told = useTold(view, tableLog, ui.playTime);
  const { turn } = told.view;
  const yours = view.you !== null && (turn?.activeSeatIds.includes(view.you) ?? false);
  const [logOpen, setLogOpen] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);

  useEffect(() => {
    if (refusal === null) return;
    show(refusal.message);
    buzz(40);
  }, [refusal, show]);
  useEffect(() => {
    if (yours) buzz(20);
  }, [yours]);

  const { Table: GameTable, Tray, Provider = Fragment } = ui;
  const gameLog =
    told.view.game !== null && ui.log !== undefined
      ? ui.log(told.view.game, nameIn(view.seats))
      : [];
  const history = useHistory(told.log, gameLog).map((e) => ({
    id: e.id,
    text: describeEntry(e, view.seats),
  }));

  const finished = view.phase === 'finished';
  const played = finished && view.game !== null && view.endedBy === null;
  const [resultShown, showResult] = useResultShown(
    finished,
    finished && told.view.phase === 'finished',
    view.gameNumber,
    (played ? ui.endingTime?.(view.game) : undefined) ?? LAST_LOOK,
  );
  const [attempt, setAttempt] = useState(0);
  const me = view.seats.find((s) => s.id === view.you);
  // Whoever sat down after the game has a seat but no part in it, like a watcher.
  const player = me !== undefined && view.players.includes(me.id) ? me.id : null;
  const myself = me === undefined ? undefined : drawnBy(ui, view, me);
  const deadline = turn?.deadline ?? null;
  const timeLeft = (at: number) => client.timeLeft(at);
  const moves = {
    send: (intent: unknown) => client.act(intent),
    pending: snapshot.pending,
    connected: snapshot.synced,
  };
  const across = railAcross(ui, layout, stage);
  const seatsHere = (
    <Seats
      view={view}
      turn={turn}
      ui={ui}
      layout={layout}
      stage={stage}
      insets={insets}
      moves={moves}
      timeLeft={timeLeft}
    />
  );
  const tableProps =
    view.game === null
      ? null
      : {
          view: view.game,
          room: view,
          you: player,
          ...moves,
          // Only moves are the game's: it has no part in the chat, and a signal is no loss.
          refusal: refusal?.of === 'chat' || refusal?.of === 'signal' ? null : refusal,
          layout,
          stage,
          insets,
          seats,
          signals: client.signals,
          resultShown,
          showResult,
        };

  return (
    <div ref={root} className="relative h-full">
      <Provider>
        {/* The stage: the whole table, the game's to draw. The frame floats over it. */}
        <main
          ref={stageRef}
          aria-label="Table"
          className="absolute inset-0 overflow-hidden"
        >
          {/* A rematch starts on a fresh table; until then the last one stays, under the result. */}
          {tableProps !== null ? (
            <CatchBoundary
              getResetKey={() => `${view.gameNumber}:${attempt}`}
              errorComponent={() => (
                <TableTrouble onRetry={() => setAttempt(attempt + 1)} />
              )}
            >
              <GameTable key={view.gameNumber} {...tableProps} />
            </CatchBoundary>
          ) : null}
        </main>
        <TurnAnnouncer yours={yours} ended={resultShown ? ending(view) : null} />
        <header
          data-frame-edge="top"
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 px-safe pt-[max(0.5rem,env(safe-area-inset-top))]"
        >
          <TopBar
            entry={entry}
            view={view}
            ui={ui}
            layout={layout}
            status={snapshot.status}
            connected={snapshot.synced}
            refusal={refusal}
            panel={panel}
            onPanel={setPanel}
            send={(msg) => client.send(msg)}
          />
          {across ? seatsHere : null}
        </header>
        {across ? null : seatsHere}
        {resultShown ? (
          // The result sits over the table, above the seats, in reach of every player.
          <div
            className={cx(
              'pointer-events-none absolute inset-0 z-20 grid p-4',
              ui.resultAside
                ? 'items-end justify-items-center sm:items-center sm:justify-items-end'
                : 'place-items-center',
            )}
          >
            <div
              className={cx(
                'pointer-events-auto max-h-full overflow-y-auto rounded-3xl border border-ink/10 bg-felt-3/85 shadow-2xl backdrop-blur-md',
                ui.resultAside ? 'max-w-[min(100%,26rem)]' : 'max-w-full',
              )}
            >
              <Finished
                view={view}
                ui={ui}
                send={(msg) => client.send(msg)}
                minPlayers={playerRange(entry, view.settings.options).min}
                onSettings={() => setPanel('settings')}
                onSit={sitDown(view, entry, client)}
                waiting={snapshot.waiting === 'rematch'}
                connected={snapshot.synced}
              />
            </div>
          </div>
        ) : null}
        <footer
          data-frame-edge="bottom"
          className={[
            'pointer-events-none absolute inset-x-0 bottom-0 items-end gap-3 px-safe pb-[max(0.75rem,env(safe-area-inset-bottom))]',
            // On a phone your tray gets the whole width, and you sit under it, between Chat and Log.
            layout === 'compact'
              ? 'grid grid-cols-[1fr_auto_1fr]'
              : 'flex justify-between',
          ].join(' ')}
        >
          <div className="pointer-events-auto col-start-1 row-start-2 justify-self-start">
            <Chat
              chat={snapshot.chat}
              me={view.you ?? view.watcher}
              seenAt={snapshot.chatSeenAt}
              onRead={client.readChat}
              refusal={refusal}
              layout={layout}
              send={(msg) => client.send(msg)}
            />
          </div>
          {me !== undefined ? (
            <section
              aria-label="Your seat"
              data-seat={me.id}
              className={[
                'flex min-w-0 *:pointer-events-auto',
                layout === 'compact'
                  ? 'col-span-3 col-start-1 row-span-2 row-start-1 flex-col-reverse items-center gap-2 *:max-w-full'
                  : 'items-end gap-4',
              ].join(' ')}
            >
              <span
                className={[
                  'flex shrink-0 items-center gap-2',
                  layout === 'compact' ? 'flex-row' : 'flex-col gap-1 pb-1',
                ].join(' ')}
              >
                {myself === undefined ? (
                  <>
                    <SeatAvatar
                      seat={me}
                      view={view}
                      turn={turn}
                      you
                      // With a rail, your row there is your seat's anchor.
                      anchor={ui.seating !== 'rail'}
                      timeLeft={timeLeft}
                    />
                    <span className="text-sm font-semibold">You</span>
                  </>
                ) : (
                  <DrawnPlayer
                    player={myself}
                    size={myself.size(stage)}
                    seat={me}
                    name="You"
                    view={view}
                    turn={turn}
                    layout={layout}
                    moves={moves}
                    timeLeft={timeLeft}
                  />
                )}
                {yours && deadline !== null ? (
                  <TurnTimer deadline={deadline} timeLeft={timeLeft} />
                ) : view.settings.turnTimerSec > 0 ? (
                  // Its room is kept, or the table would change shape with every turn.
                  <TimerSpace />
                ) : null}
              </span>
              {Tray !== undefined && tableProps !== null && player !== null ? (
                <CatchBoundary
                  getResetKey={() => `${view.gameNumber}:${attempt}`}
                  errorComponent={() => null}
                >
                  <Tray key={view.gameNumber} {...tableProps} />
                </CatchBoundary>
              ) : null}
            </section>
          ) : (
            <Watching
              view={view}
              entry={entry}
              onNext={(join) => client.send({ t: 'next', join })}
              connected={snapshot.synced}
              onClaim={(seat, as) => client.claim(seat, as)}
            />
          )}
          <div className="pointer-events-auto col-start-3 row-start-2 flex flex-wrap-reverse items-center justify-end gap-3 justify-self-end">
            <ConnectionBanner since={snapshot.disconnectedSince} />
            <Button variant="quiet" onClick={() => setLogOpen(true)}>
              Log
            </Button>
          </div>
          <Sheet
            open={logOpen}
            onClose={() => setLogOpen(false)}
            title="Table log"
            side={layout === 'compact' ? 'bottom' : 'right'}
          >
            <Log entries={history} />
          </Sheet>
        </footer>
      </Provider>
    </div>
  );
}
