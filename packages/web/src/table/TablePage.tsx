import { Button } from '@mh-tabletop/ui';
import { useEffect, useState } from 'react';

import { gameEntry } from '../games';
import type { RoomInfo } from '../room/api';
import type { RoomClient, RoomClientDeps } from '../room/client';
import { browserDeps, useRoom } from '../room/use-room';
import { HomeLink } from '../shell/HomeLink';
import { Notice } from '../shell/Notice';
import { ClosedCard } from './ClosedCard';
import { JoinCard } from './JoinCard';
import { Lobby } from './Lobby';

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

  if (client === null) return null;
  if (snapshot.outdated) {
    return (
      <Notice title="OwlGames has been updated" actions={reload}>
        Reload to keep playing; your seat is kept.
      </Notice>
    );
  }
  if (status.kind === 'closed' && status.reason !== 'no_seat') {
    return <ClosedCard reason={status.reason} onTakeBack={() => client.takeBack()} />;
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
  if (view === null) {
    return (
      <Notice
        title={status.kind === 'reconnecting' ? 'Reconnecting…' : 'Taking your seat…'}
        actions={null}
      />
    );
  }

  const entry = gameEntry(view.gameId);
  if (entry === undefined) {
    return (
      <Notice title="OwlGames has been updated" actions={reload}>
        This table plays a game this page doesn’t know yet.
      </Notice>
    );
  }
  if (view.phase === 'lobby') {
    return (
      <Lobby view={view} send={(msg) => client.send(msg)} minPlayers={entry.minPlayers} />
    );
  }
  return <Notice title={`${entry.title} is under way`} actions={<HomeLink />} />;
}
