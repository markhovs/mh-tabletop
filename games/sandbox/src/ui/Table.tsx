import { Button, Hand, Pile, type TableProps } from '@mh-tabletop/ui';

import { cardValue } from '../rules';
import type { SandboxIntent, SandboxView } from '../types';

/** A face for a sandbox card: just its value, set large. */
function Face({ card }: { card: string }) {
  return <span aria-hidden="true">{cardValue(card)}</span>;
}

export function Table({
  view,
  room,
  you,
  send,
  pending,
  layout,
  connected,
  insets,
}: TableProps<SandboxView, SandboxIntent>) {
  const yourTurn = connected && you !== null && view.active === you;
  const waiting = pending !== null;
  const nameOf = (id: string) => room.seats.find((s) => s.id === id)?.name ?? 'Someone';
  const others = room.seats.filter((s) => s.id !== you);

  return (
    <div
      className="flex h-full flex-col"
      style={{
        paddingTop: insets.top,
        paddingRight: insets.right,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
      }}
    >
      <div
        className={[
          'grid flex-1 content-center justify-center gap-4 px-4',
          layout === 'compact' ? 'grid-cols-2' : 'grid-cols-3',
        ].join(' ')}
      >
        {others.map((seat) => (
          <Pile key={seat.id} label={`Played by ${seat.name}`}>
            <div className="flex min-h-14 min-w-24 items-center justify-center gap-1 rounded-2xl bg-black/15 px-3 py-2">
              {(view.played[seat.id] ?? []).slice(-4).map((card) => (
                <span
                  key={card}
                  className="grid h-12 w-9 place-items-center rounded-lg bg-card font-display text-lg font-extrabold text-card-ink shadow-md"
                >
                  {cardValue(card)}
                </span>
              ))}
            </div>
            <span className="text-xs text-ink-muted">{seat.name}</span>
          </Pile>
        ))}
      </div>

      <p className="flex justify-center gap-2 text-center font-display text-sm text-ink-muted">
        <span>Round {view.round}</span>
        <span aria-hidden="true">·</span>
        <span>{view.deckCount} left</span>
        {view.active !== null && !yourTurn ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{nameOf(view.active)} is playing</span>
          </>
        ) : null}
      </p>

      <Hand
        label="Your hand"
        cards={view.hand.map((card) => ({
          id: card,
          label: String(cardValue(card)),
          face: <Face card={card} />,
        }))}
        disabled={!yourTurn || waiting}
        onPlay={(card) => send({ type: 'play', card })}
      />
      <div className="flex justify-center pb-2">
        <Button
          variant="quiet"
          disabled={!yourTurn}
          pending={waiting}
          onClick={() => send({ type: 'pass' })}
        >
          Pass
        </Button>
      </div>
    </div>
  );
}
