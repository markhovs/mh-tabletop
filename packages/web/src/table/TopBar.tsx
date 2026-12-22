import type { ClientMessage, RoomView } from '@mh-tabletop/platform';
import { Button, type GameUi, type Layout, type Refusal, Sheet } from '@mh-tabletop/ui';
import type { GameEntry } from '../games';
import type { Status } from '../room/client';
import { ConnectionDot } from './ConnectionDot';
import { spacedCode } from './code';
import { Invite } from './Invite';
import { People } from './People';
import { MuteButton, SoundPanel } from './Sound';
import { TableSettings } from './TableSettings';

export type Panel = 'menu' | 'people' | 'settings' | 'sound' | 'rules' | 'leave';
const TITLES = {
  menu: 'Menu',
  people: 'People',
  settings: 'Settings',
  sound: 'Sound',
  rules: 'How to play',
  leave: 'Leave the table?',
} satisfies Record<Panel, string>;

/**
 * The game's name and the table's code, who watches, the sound, and a menu
 * with the invite, the people, the settings, the sound, the rules and the way out.
 */
export function TopBar({
  entry,
  view,
  ui,
  layout,
  status,
  connected,
  refusal,
  panel,
  onPanel,
  send,
}: {
  entry: GameEntry;
  view: RoomView<unknown>;
  ui: GameUi<unknown, unknown>;
  layout: Layout;
  status: Status;
  /** Whether messages can reach the room right now. */
  connected: boolean;
  /** Why the room turned the last message down. */
  refusal: Refusal | null;
  /** The panel that is open, if any. */
  panel: Panel | null;
  onPanel(panel: Panel | null): void;
  send(
    msg: Extract<ClientMessage, { t: 'remove' | 'settings' | 'password' | 'leave' }>,
  ): void;
}) {
  const { Rules } = ui;
  const { title } = entry;
  const watching = view.watchers.length;
  const close = () => onPanel(null);

  return (
    <div className="flex items-center gap-2">
      <div className="pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-full bg-black/30 px-3 py-1 max-[359px]:px-2.5 backdrop-blur-md">
        <ConnectionDot status={status} />
        {/* One line high: where there's no room for both, the code wraps out of sight. The menu has it too. */}
        <div className="flex h-7 min-w-0 flex-wrap items-center gap-x-2.5 overflow-hidden">
          <h1 className="max-w-full truncate font-display text-xl leading-7 max-[359px]:text-lg font-extrabold">
            {title}
          </h1>
          <span className="text-xs leading-7 tracking-[0.12em] text-ink-muted">
            <span className="sr-only">Table code </span>
            <span>{spacedCode(view.code)}</span>
          </span>
        </div>
      </div>
      <span className="flex-1" />
      <span className="pointer-events-auto flex shrink-0 gap-2">
        {watching > 0 ? (
          <Button
            variant="quiet"
            aria-label={`${watching} watching`}
            onClick={() => onPanel('people')}
            className="px-3!"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="size-5"
            >
              <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            {watching}
          </Button>
        ) : null}
        <MuteButton />
        {/* On phones a sign says Menu, so the game’s name keeps its room whatever the font. */}
        <Button
          variant="quiet"
          aria-label="Menu"
          onClick={() => onPanel('menu')}
          className="max-[399px]:px-3!"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="hidden size-5 max-[399px]:block"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
          <span className="max-[399px]:hidden">Menu</span>
        </Button>
      </span>

      {/* One sheet for all of them, so closing any leads back to the button that opened it. */}
      <Sheet
        open={panel !== null}
        onClose={close}
        title={TITLES[panel ?? 'menu']}
        side={layout === 'compact' ? 'bottom' : 'right'}
      >
        {panel === 'menu' ? (
          <div className="flex flex-col gap-3">
            <Invite code={view.code} title={title} password={view.password} />
            <Button variant="quiet" onClick={() => onPanel('people')}>
              People
            </Button>
            <Button variant="quiet" onClick={() => onPanel('settings')}>
              Settings
            </Button>
            <Button variant="quiet" onClick={() => onPanel('sound')}>
              Sound
            </Button>
            {Rules !== undefined ? (
              <Button variant="quiet" onClick={() => onPanel('rules')}>
                How to play
              </Button>
            ) : null}
            <Button variant="quiet" onClick={() => onPanel('leave')}>
              Leave the table
            </Button>
          </div>
        ) : null}
        {panel === 'people' ? (
          <People
            view={view}
            connected={connected}
            onRemove={(id) => send({ t: 'remove', id })}
          />
        ) : null}
        {panel === 'settings' ? (
          <TableSettings
            view={view}
            entry={entry}
            connected={connected}
            refusal={refusal}
            send={send}
          />
        ) : null}
        {panel === 'sound' ? <SoundPanel /> : null}
        {panel === 'rules' && Rules !== undefined ? (
          <Rules options={view.settings.options} players={view.players.length} />
        ) : null}
        {panel === 'leave' ? (
          <div className="flex flex-col gap-4">
            {view.phase === 'playing' && view.you !== null ? (
              <p>
                You can come back from “Your tables” on the first page while the game
                runs.
              </p>
            ) : null}
            <div className="flex gap-3">
              <Button onClick={() => send({ t: 'leave' })} disabled={!connected}>
                Leave
              </Button>
              <Button variant="quiet" onClick={close}>
                Stay
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
