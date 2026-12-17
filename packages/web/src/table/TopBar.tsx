import type { RoomView } from '@mh-tabletop/platform';
import { Button, type GameUi, type Layout, Sheet } from '@mh-tabletop/ui';
import { useState } from 'react';

import type { Status } from '../room/client';
import { ConnectionDot } from './ConnectionDot';
import { spacedCode } from './code';
import { Invite } from './Invite';

type Panel = 'menu' | 'rules' | 'leave';
const TITLES = {
  menu: 'Menu',
  rules: 'How to play',
  leave: 'Leave the table?',
} satisfies Record<Panel, string>;

/** The game's name and the table's code, and a menu with the rules, the invite and the way out. */
export function TopBar({
  title,
  view,
  ui,
  layout,
  status,
  connected,
  onLeave,
}: {
  title: string;
  view: RoomView<unknown>;
  ui: GameUi<unknown, unknown>;
  layout: Layout;
  status: Status;
  /** Whether messages can reach the room right now. */
  connected: boolean;
  onLeave(): void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const { Rules } = ui;
  const close = () => setPanel(null);

  return (
    <div className="flex items-center gap-3">
      <div className="pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-full bg-black/30 px-4 py-1 backdrop-blur-md">
        <ConnectionDot status={status} />
        <h1 className="min-w-0 truncate font-display text-xl font-extrabold">{title}</h1>
        {/* On the narrowest phones the name needs the room; the menu has the code too. */}
        <span className="shrink-0 text-xs tracking-[0.12em] text-ink-muted @max-[24rem]:hidden">
          <span className="sr-only">Table code </span>
          <span>{spacedCode(view.code)}</span>
        </span>
      </div>
      <span className="flex-1" />
      <span className="pointer-events-auto">
        <Button variant="quiet" onClick={() => setPanel('menu')}>
          Menu
        </Button>
      </span>

      {/* One sheet for all three, so closing any of them leads back to the Menu button. */}
      <Sheet
        open={panel !== null}
        onClose={close}
        title={TITLES[panel ?? 'menu']}
        side={layout === 'compact' ? 'bottom' : 'right'}
      >
        {panel === 'menu' ? (
          <div className="flex flex-col gap-3">
            <Invite code={view.code} title={title} />
            {Rules !== undefined ? (
              <Button variant="quiet" onClick={() => setPanel('rules')}>
                How to play
              </Button>
            ) : null}
            <Button variant="quiet" onClick={() => setPanel('leave')}>
              Leave the table
            </Button>
          </div>
        ) : null}
        {panel === 'rules' && Rules !== undefined ? <Rules /> : null}
        {panel === 'leave' ? (
          <div className="flex flex-col gap-4">
            {view.phase === 'playing' ? (
              <p>You can come back from Resume while the game runs.</p>
            ) : null}
            <div className="flex gap-3">
              <Button onClick={onLeave} disabled={!connected}>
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
