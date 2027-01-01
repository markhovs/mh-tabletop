import { playerRange, type RoomView } from '@mh-tabletop/platform';
import type { LogEntry, Refusal } from '@mh-tabletop/ui';
import { Button, useToasts } from '@mh-tabletop/ui';
import { useNavigate } from '@tanstack/react-router';
import { useDeferredValue, useEffect, useRef, useState, ViewTransition } from 'react';

import { gameEntry } from '../games';
import type { RoomInfo } from '../room/api';
import type { RoomClient, RoomClientDeps } from '../room/client';
import { localSeatStore } from '../room/seats';
import { browserDeps, useRoom } from '../room/use-room';
import { HomeLink } from '../shell/HomeLink';
import { Notice } from '../shell/Notice';
import { owlToStart } from '../shell/OwlPicker';
import { ClosedCard } from './ClosedCard';
import { forgetUi, loadUi } from './game-ui';
import { type Draft, JoinCard } from './JoinCard';
import { Lobby } from './Lobby';
import { moveText, newMoves, platformLog } from './platform-log';
import { SeatRequests } from './SeatRequests';
import { sitDown } from './sit-down';
import { TableShell } from './TableShell';

type InfoState = RoomInfo | null | 'loading' | 'error';

/** Shows `request` through `set` as it settles; the returned function stops that. */
function track(request: Promise<RoomInfo | null>, set: (info: InfoState) => void) {
  let live = true;
  set('loading');
  request.then(
    (info) => live && set(info),
    () => live && set('error'),
  );
  return () => {
    live = false;
  };
}

const ASK_AGAIN = 5_000;

/** The room's public description, kept up to date while `wanted`; `retry` starts over. */
function useRoomInfo(client: RoomClient | null, wanted: boolean) {
  const [info, setInfo] = useState<InfoState>('loading');
  useEffect(() => {
    if (client === null || !wanted) return;
    const stop = track(client.describe(), setInfo);
    // A seat can be asked for once its player is away: notice when that happens.
    const again = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      client.describe().then(
        (next) => here && setInfo(next),
        // Out of reach for a moment: what is known still stands.
        () => {},
      );
    }, ASK_AGAIN);
    let here = true;
    return () => {
      here = false;
      clearInterval(again);
      stop();
    };
  }, [client, wanted]);
  const retry = () => {
    if (client !== null) track(client.describe(), setInfo);
  };
  return { info, setInfo, retry };
}

const NO_ANSWER: Refusal = {
  code: 'no_answer',
  message: 'The table didn’t answer. Try again.',
};

/** Ending the game of a table everyone has left; `onInfo` hears how the table stands after it. */
function useEndGame(client: RoomClient | null, onInfo: (info: RoomInfo | null) => void) {
  const [ending, setEnding] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const end = async (key: { password?: string }) => {
    if (client === null) return;
    setEnding(true);
    setRefusal(null);
    try {
      setRefusal(await client.endGame(key));
      onInfo(await client.describe());
    } catch {
      setRefusal(NO_ANSWER);
    }
    setEnding(false);
  };
  return { ending, refusal, end, forget: () => setRefusal(null) };
}

const LOG_SIZE = 50;

/** The table's history as the platform saw it, built up from each new view. */
function useTableLog(view: RoomView<unknown> | null): LogEntry[] {
  const [log, setLog] = useState<LogEntry[]>([]);
  const previous = useRef<RoomView<unknown> | null>(null);
  const count = useRef(0);
  useEffect(() => {
    if (view === null) return;
    const entries = platformLog(previous.current, view).map((entry) => ({
      ...entry,
      id: `table-${count.current++}`,
    }));
    previous.current = view;
    if (entries.length > 0) setLog((log) => [...log, ...entries].slice(-LOG_SIZE));
  }, [view]);
  return log;
}

/** Tells the player when a seat moves to another device while they are here. */
function useMoveNews(view: RoomView<unknown> | null) {
  const { show } = useToasts();
  const previous = useRef<RoomView<unknown> | null>(null);
  useEffect(() => {
    if (view === null) return;
    if (previous.current !== null) {
      for (const move of newMoves(previous.current, view)) show(moveText(move));
    }
    previous.current = view;
  }, [view, show]);
}

const reload = (
  <Button key="reload" onClick={() => location.reload()}>
    Reload
  </Button>
);

/** One table, whatever state it is in: joining, lobby, playing, finished or closed. */
export function TablePage({
  code,
  makeDeps = browserDeps,
}: {
  code: string;
  makeDeps?: (code: string) => RoomClientDeps;
}) {
  const { client, snapshot } = useRoom(code, makeDeps);
  const { status, view } = snapshot;
  const seatless =
    snapshot.claiming !== null ||
    status.kind === 'idle' ||
    (status.kind === 'closed' && status.reason === 'no_seat');
  const { info, setInfo, retry } = useRoomInfo(client, seatless);
  const over = useEndGame(client, setInfo);
  const [draft, setDraft] = useState<Draft>(() => ({
    name: localSeatStore(localStorage).lastName() ?? '',
    password: '',
    owl: owlToStart(),
  }));
  const tableLog = useTableLog(view);
  useMoveNews(view);
  // Deferred, so moving between the lobby and the table runs as a view transition.
  const stage = useDeferredValue(
    view === null ? null : view.phase === 'lobby' ? 'lobby' : 'table',
  );
  const entry = view === null ? undefined : gameEntry(view.gameId);
  // Fetch the game's table while people gather, so the start isn't kept waiting.
  useEffect(() => {
    if (entry !== undefined && stage === 'lobby')
      // A failed early fetch is forgotten; the start tries again.
      void loadUi(entry).catch(() => forgetUi(entry));
  }, [entry, stage]);

  // Leaving leads home; Back shouldn't bring a player to a table they left.
  const closed = status.kind === 'closed' ? status.reason : null;
  const left = closed === 'left';
  const navigate = useNavigate();
  useEffect(() => {
    if (left) void navigate({ to: '/', replace: true });
  }, [left, navigate]);

  if (client === null || closed === 'left') return null;
  if (snapshot.outdated) {
    return (
      <Notice
        title="OwlGames has been updated"
        actions={
          <>
            {reload}
            <HomeLink />
          </>
        }
      >
        Reload to keep playing; your seat is kept.
      </Notice>
    );
  }
  if (closed === 'elsewhere' || closed === 'gone' || closed === 'removed') {
    return <ClosedCard reason={closed} onTakeBack={() => client.takeBack()} />;
  }
  if (seatless) {
    if (info === 'loading') return <Notice title="Finding the table…" actions={null} />;
    if (info === 'error') {
      return (
        <Notice
          title="Can’t reach OwlGames"
          actions={
            <>
              <Button onClick={retry}>Try again</Button>
              <HomeLink />
            </>
          }
        >
          Check your connection.
        </Notice>
      );
    }
    if (info === null) return <ClosedCard reason="gone" onTakeBack={() => {}} />;
    return (
      <JoinCard
        info={info}
        draft={draft}
        onDraft={setDraft}
        problem={over.refusal ?? snapshot.refusal}
        onEnd={over.end}
        ending={over.ending}
        onJoin={(as) => {
          over.forget();
          client.connect(as);
        }}
        onWatch={(as) => {
          over.forget();
          client.watch({ owl: owlToStart(), ...as });
        }}
        claiming={snapshot.claiming}
        reached={status.kind === 'open'}
        onClaim={(seat, as) => {
          over.forget();
          client.claim(seat, as);
        }}
        onCancel={() => client.cancelClaim()}
      />
    );
  }
  // `stage` trails `view` by a render; until it catches up there is no screen to choose.
  if (view === null || stage === null) {
    return (
      <Notice
        title={status.kind === 'reconnecting' ? 'Reconnecting…' : 'Taking your seat…'}
        actions={<HomeLink />}
      />
    );
  }
  if (entry === undefined) {
    return (
      <Notice title="OwlGames has been updated" actions={reload}>
        This table plays a game this page doesn’t know yet.
      </Notice>
    );
  }
  return (
    <>
      <SeatRequests
        view={view}
        connected={snapshot.synced}
        onAnswer={(claim, allow) => client.send({ t: 'admit', claim, allow })}
      />
      <ViewTransition key={stage}>
        {stage === 'lobby' ? (
          <Lobby
            view={view}
            send={(msg) => client.send(msg)}
            minPlayers={playerRange(entry, view.settings.options).min}
            connected={snapshot.synced}
            disconnectedSince={snapshot.disconnectedSince}
            refusal={snapshot.refusal}
            waiting={snapshot.waiting === 'start'}
            onSit={sitDown(view, entry, client)}
          />
        ) : (
          <TableShell
            entry={entry}
            view={view}
            snapshot={snapshot}
            client={client}
            tableLog={tableLog}
          />
        )}
      </ViewTransition>
    </>
  );
}
