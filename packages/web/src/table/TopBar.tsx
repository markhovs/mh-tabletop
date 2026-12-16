import type { RoomView } from '@mh-tabletop/platform';
import { Button, type GameUi, type Layout, Sheet } from '@mh-tabletop/ui';
import { useState } from 'react';

import { Invite } from './Invite';
import { TurnTimer } from './TurnTimer';

type Panel = 'menu' | 'rules' | 'leave';

/** The game's name, the turn clock, and a menu with the rules, the invite and the way out. */
export function TopBar({
  title,
  view,
  ui,
  layout,
  timeLeft,
  connected,
  onLeave,
}: {
  title: string;
  view: RoomView<unknown>;
  ui: GameUi<unknown, unknown>;
  layout: Layout;
  timeLeft(deadline: number): number;
  /** Whether messages can reach the room right now. */
  connected: boolean;
  onLeave(): void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const deadline = view.turn?.deadline ?? null;
  const { Rules } = ui;
  const side = layout === 'compact' ? 'bottom' : 'right';
  const close = () => setPanel(null);

  return (
    <div className="flex items-center gap-3">
      <h1 className="pointer-events-auto min-w-0 truncate rounded-full bg-black/30 px-4 py-1 font-display text-xl font-extrabold backdrop-blur-md">
        {title}
      </h1>
      <span className="flex-1" />
      {deadline !== null ? (
        <span className="pointer-events-auto">
          <TurnTimer deadline={deadline} timeLeft={timeLeft} />
        </span>
      ) : null}
      <span className="pointer-events-auto">
        <Button variant="quiet" onClick={() => setPanel('menu')}>
          Menu
        </Button>
      </span>

      <Sheet open={panel === 'menu'} onClose={close} title="Menu" side={side}>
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
      </Sheet>

      {Rules !== undefined ? (
        <Sheet open={panel === 'rules'} onClose={close} title="How to play" side={side}>
          <Rules />
        </Sheet>
      ) : null}

      <Sheet
        open={panel === 'leave'}
        onClose={close}
        title="Leave the table?"
        side={side}
      >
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
      </Sheet>
    </div>
  );
}
