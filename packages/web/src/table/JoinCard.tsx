import { zName } from '@mh-tabletop/platform';
import { Button } from '@mh-tabletop/ui';
import { useState } from 'react';

import { gameEntry } from '../games';
import type { RoomInfo } from '../room/api';
import { localSeatStore } from '../room/seats';
import { Field, NameInput, Page, Panel } from '../shell/form';
import { HomeLink } from '../shell/HomeLink';

/** Opening an invite without a seat: what the table is, and a name to sit down with. */
export function JoinCard({
  info,
  onJoin,
  problem = null,
  busy = false,
}: {
  info: RoomInfo;
  onJoin(name: string): void;
  /** Why the server turned the last join down. */
  problem?: string | null;
  busy?: boolean;
}) {
  const [name, setName] = useState(() => localSeatStore(localStorage).lastName() ?? '');
  const title = gameEntry(info.gameId)?.title ?? 'game';
  const parsed = zName.safeParse(name);
  const blocked =
    info.phase !== 'lobby'
      ? 'This game has already started.'
      : info.seats >= info.maxPlayers
        ? 'This table is full.'
        : null;

  return (
    <Page>
      <Panel>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-extrabold">Join a {title} table</h1>
          <p className="text-ink/75">
            {info.seats} of {info.maxPlayers} seats taken
          </p>
        </div>
        {blocked !== null ? (
          <>
            <p>{blocked}</p>
            <HomeLink />
          </>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (parsed.success && !busy) onJoin(parsed.data);
            }}
          >
            <Field label="Your name">
              {(id) => <NameInput id={id} value={name} onChange={setName} />}
            </Field>
            {problem !== null ? (
              <p role="alert" className="text-[#ffb4a2]">
                {problem}
              </p>
            ) : null}
            <Button type="submit" disabled={!parsed.success} pending={busy}>
              Join
            </Button>
          </form>
        )}
      </Panel>
    </Page>
  );
}
