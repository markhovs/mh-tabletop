import { type ClientMessage, type RoomView, randomOwl } from '@mh-tabletop/platform';
import { Button, type Refusal } from '@mh-tabletop/ui';

import { gameEntry } from '../games';
import { localSeatStore } from '../room/seats';
import { Page, Panel } from '../shell/form';
import { ConnectionBanner } from './ConnectionBanner';
import { HowToPlay } from './HowToPlay';
import { Invite } from './Invite';
import { People } from './People';
import { TableSettings } from './TableSettings';

type LobbyMessage = Extract<
  ClientMessage,
  { t: 'ready' | 'owl' | 'remove' | 'settings' | 'password' | 'start' | 'leave' }
>;

/** Before the game: who's here and ready, the invite, the settings, and Start for the host. */
export function Lobby({
  view,
  send,
  minPlayers,
  connected,
  disconnectedSince,
  refusal,
  waiting,
  onSit,
}: {
  view: RoomView<unknown>;
  send(msg: LobbyMessage): void;
  minPlayers: number;
  /** Whether messages can reach the room right now. */
  connected: boolean;
  disconnectedSince: number | null;
  /** Why the room turned the last message down. */
  refusal: Refusal | null;
  /** Start was pressed and the room hasn't answered yet. */
  waiting: boolean;
  /** Takes a seat, for a watcher while there is one free. */
  onSit: (() => void) | null;
}) {
  const entry = gameEntry(view.gameId);
  const host = view.you === view.hostSeatId;
  const me = view.seats.find((s) => s.id === view.you);
  const enough = view.seats.length >= minPlayers;
  const allReady = view.seats.every((s) => s.ready);
  const waitingFor = !enough
    ? `Needs at least ${minPlayers} players`
    : !allReady
      ? 'Waiting for everyone to be ready'
      : null;

  return (
    <Page>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">
          {entry?.title ?? 'A table'}
        </h1>
        {entry === undefined ? null : (
          <HowToPlay
            entry={entry}
            options={view.settings.options}
            players={view.seats.length}
          />
        )}
      </div>
      <Panel>
        <Invite
          code={view.code}
          title={entry?.title ?? 'A game'}
          password={view.password}
        />
      </Panel>
      <Panel>
        <People
          view={view}
          connected={connected}
          onRemove={(id) => send({ t: 'remove', id })}
          onShuffle={
            me === undefined
              ? null
              : () => {
                  const others = view.seats.filter((s) => s.id !== me.id && !s.open);
                  const owl = randomOwl(
                    Math.random,
                    others.map((s) => s.owl),
                  );
                  localSeatStore(localStorage).setLastOwl(owl);
                  send({ t: 'owl', owl });
                }
          }
        />
        {me !== undefined ? (
          <Button
            variant={me.ready ? 'quiet' : 'primary'}
            disabled={!connected}
            onClick={() => send({ t: 'ready', ready: !me.ready })}
          >
            {me.ready ? 'Not ready yet' : 'I’m ready'}
          </Button>
        ) : (
          <p className="text-center text-ink-muted">You’re watching</p>
        )}
        {onSit !== null ? (
          <Button disabled={!connected} onClick={onSit}>
            Sit down
          </Button>
        ) : null}
      </Panel>
      <Panel>
        <h2 className="font-display text-lg font-bold">Settings</h2>
        <TableSettings
          view={view}
          entry={entry ?? { timers: false, options: [] }}
          connected={connected}
          refusal={refusal}
          send={send}
        />
      </Panel>
      <div className="flex flex-col gap-2">
        {host ? (
          <>
            <Button
              disabled={waitingFor !== null || !connected}
              pending={waiting}
              onClick={() => send({ t: 'start' })}
            >
              Start
            </Button>
            {waitingFor !== null ? (
              <p className="text-center text-sm text-ink-muted">{waitingFor}</p>
            ) : null}
          </>
        ) : (
          <p className="text-center text-ink-muted">Waiting for the host</p>
        )}
        {refusal !== null ? (
          <p role="alert" className="text-center text-[#ffb4a2]">
            {refusal.message}
          </p>
        ) : null}
        <div className="flex justify-center">
          <ConnectionBanner since={disconnectedSince} />
        </div>
        <Button
          variant="quiet"
          disabled={!connected}
          onClick={() => send({ t: 'leave' })}
        >
          Leave
        </Button>
      </div>
    </Page>
  );
}
