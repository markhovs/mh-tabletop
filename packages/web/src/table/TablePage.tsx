import type { RoomView } from '@mh-tabletop/platform';
import type { LogEntry } from '@mh-tabletop/ui';
import { Button } from '@mh-tabletop/ui';
import { useNavigate } from '@tanstack/react-router';
import { useDeferredValue, useEffect, useRef, useState, ViewTransition } from 'react';

import { gameEntry } from '../games';
import type { RoomInfo } from '../room/api';
import type { RoomClient, RoomClientDeps } from '../room/client';
import { browserDeps, useRoom } from '../room/use-room';
import { HomeLink } from '../shell/HomeLink';
import { Notice } from '../shell/Notice';
import { ClosedCard } from './ClosedCard';
import { forgetUi, loadUi } from './game-ui';
import { JoinCard } from './JoinCard';
import { Lobby } from './Lobby';
import { platformLog } from './platform-log';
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

/** The room's public description, fetched while `wanted`; `retry` asks again. */
function useRoomInfo(client: RoomClient | null, wanted: boolean) {
  const [info, setInfo] = useState<InfoState>('loading');
  useEffect(() => {
    if (client === null || !wanted) return;
    return track(client.describe(), setInfo);
  }, [client, wanted]);
  const retry = () => {
    if (client !== null) track(client.describe(), setInfo);
  };
  return { info, retry };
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
    status.kind === 'idle' || (status.kind === 'closed' && status.reason === 'no_seat');
  const { info, retry } = useRoomInfo(client, seatless);
  const tableLog = useTableLog(view);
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
  if (closed === 'elsewhere' || closed === 'gone') {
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
        problem={snapshot.refusal?.message ?? null}
        onJoin={(name) => client.connect({ name })}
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
    <ViewTransition key={stage}>
      {stage === 'lobby' ? (
        <Lobby
          view={view}
          send={(msg) => client.send(msg)}
          minPlayers={entry.minPlayers}
          connected={snapshot.synced}
          disconnectedSince={snapshot.disconnectedSince}
          refusal={snapshot.refusal}
          waiting={snapshot.waiting === 'start'}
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
  );
}
