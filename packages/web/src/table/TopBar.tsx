import type { ClientMessage, RoomView } from '@mh-tabletop/platform';
import { Button, type GameUi, type Layout, Sheet } from '@mh-tabletop/ui';
import type { GameEntry } from '../games';
import type { Status } from '../room/client';
import { ConnectionDot } from './ConnectionDot';
import { spacedCode } from './code';
import { Invite } from './Invite';
import { People } from './People';
import { TableSettings } from './TableSettings';

export type Panel = 'menu' | 'people' | 'settings' | 'rules' | 'leave';
const TITLES = {
  menu: 'Menu',
  people: 'People',
  settings: 'Settings',
  rules: 'How to play',
  leave: 'Leave the table?',
} satisfies Record<Panel, string>;

/**
 * The game's name and the table's code, who watches, and a menu with the
 * invite, the people, the settings, the rules and the way out.
 */
export function TopBar({
  entry,
  view,
  ui,
  layout,
  status,
  connected,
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
    <div className="flex items-center gap-3">
      <div className="pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-full bg-black/30 px-4 py-1 backdrop-blur-md">
        <ConnectionDot status={status} />
        <h1 className="min-w-0 truncate font-display text-xl font-extrabold">{title}</h1>
        {/* On the narrowest phones the name needs the room; the menu has the code too. */}
        {/* The name goes first where there's no room for both: the menu has the code too. */}
        <span
          className={`shrink-0 text-xs tracking-[0.12em] text-ink-muted ${
            watching > 0 ? '@max-[30rem]:hidden' : '@max-[24rem]:hidden'
          }`}
        >
          <span className="sr-only">Table code </span>
          <span>{spacedCode(view.code)}</span>
        </span>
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
        <Button variant="quiet" onClick={() => onPanel('menu')}>
          Menu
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
          <TableSettings view={view} entry={entry} connected={connected} send={send} />
        ) : null}
        {panel === 'rules' && Rules !== undefined ? <Rules /> : null}
        {panel === 'leave' ? (
          <div className="flex flex-col gap-4">
            {view.phase === 'playing' && view.you !== null ? (
              <p>You can come back from Resume while the game runs.</p>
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
