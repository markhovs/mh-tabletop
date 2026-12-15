import type { ClientMessage, RoomView } from '@mh-tabletop/platform';
import { Avatar, Button } from '@mh-tabletop/ui';

import { gameEntry } from '../games';
import { Page, Panel } from '../shell/form';
import { SettingsFields, SettingsSummary } from '../shell/SettingsFields';
import { Invite } from './Invite';

type LobbyMessage = Extract<
  ClientMessage,
  { t: 'ready' | 'settings' | 'start' | 'leave' }
>;

/** Before the game: who's here and ready, the invite, the settings, and Start for the host. */
export function Lobby({
  view,
  send,
  minPlayers,
}: {
  view: RoomView<unknown>;
  send(msg: LobbyMessage): void;
  minPlayers: number;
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
      <h1 className="font-display text-3xl font-extrabold">
        {entry?.title ?? 'A table'}
      </h1>
      <Panel>
        <Invite code={view.code} title={entry?.title ?? 'A game'} />
      </Panel>
      <Panel>
        <ul aria-label="Players" className="flex flex-col gap-3">
          {view.seats.map((seat) => (
            <li key={seat.id} className="flex items-center gap-3">
              <Avatar
                seatId={seat.id}
                name={seat.name}
                host={seat.id === view.hostSeatId}
                away={!seat.connected}
              />
              <span className="flex flex-1 items-baseline gap-1.5">
                <span className="font-semibold">{seat.name}</span>
                {seat.id === view.you ? (
                  <span className="text-sm text-ink/60">(you)</span>
                ) : null}
              </span>
              <span className={seat.ready ? 'text-accent' : 'text-ink/55'}>
                {seat.ready ? 'Ready' : 'Not ready'}
              </span>
            </li>
          ))}
        </ul>
        {me !== undefined ? (
          <Button
            variant={me.ready ? 'quiet' : 'primary'}
            onClick={() => send({ t: 'ready', ready: !me.ready })}
          >
            {me.ready ? 'Not ready yet' : 'I’m ready'}
          </Button>
        ) : null}
      </Panel>
      <Panel>
        <h2 className="font-display text-lg font-bold">Settings</h2>
        {host ? (
          <SettingsFields
            settings={view.settings}
            onChange={(settings) => send({ t: 'settings', settings })}
            timers={entry?.timers ?? false}
          />
        ) : (
          <SettingsSummary settings={view.settings} />
        )}
      </Panel>
      <div className="flex flex-col gap-2">
        {host ? (
          <>
            <Button disabled={waitingFor !== null} onClick={() => send({ t: 'start' })}>
              Start
            </Button>
            {waitingFor !== null ? (
              <p className="text-center text-sm text-ink/70">{waitingFor}</p>
            ) : null}
          </>
        ) : (
          <p className="text-center text-ink/75">Waiting for the host</p>
        )}
        <Button variant="quiet" onClick={() => send({ t: 'leave' })}>
          Leave
        </Button>
      </div>
    </Page>
  );
}
