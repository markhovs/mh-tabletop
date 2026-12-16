import { Button, Hand, type TableProps } from '@mh-tabletop/ui';
import { cardValue } from '../rules';
import type { SandboxIntent, SandboxView } from '../types';
import { deckPoint } from './deck';
import { Face } from './Face';

/** Your hand and Pass, in your seat at the bottom of the table. */
export function Tray({
  view,
  you,
  send,
  pending,
  layout,
  connected,
}: TableProps<SandboxView, SandboxIntent>) {
  const yourTurn = connected && you !== null && view.active === you;
  const waiting = pending !== null;
  return (
    <div
      className={[
        'flex items-center gap-3',
        layout === 'compact' ? 'flex-col' : 'flex-row',
      ].join(' ')}
    >
      <Hand
        label="Your hand"
        cards={view.hand.map((card) => ({
          id: card,
          label: String(cardValue(card)),
          face: <Face card={card} />,
        }))}
        disabled={!yourTurn || waiting}
        onPlay={(card) => send({ type: 'play', card })}
        dealFrom={deckPoint}
      />
      <Button
        variant="quiet"
        disabled={!yourTurn}
        pending={waiting}
        onClick={() => send({ type: 'pass' })}
      >
        Pass
      </Button>
    </div>
  );
}
