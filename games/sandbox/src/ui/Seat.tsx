import type { SeatProps } from '@mh-tabletop/ui';

import type { SandboxView } from '../types';

export function Seat({ seatId, view }: SeatProps<SandboxView>) {
  const cards = view.handCounts[seatId] ?? 0;
  return (
    <span className="text-xs text-ink-muted">
      {cards} {cards === 1 ? 'card' : 'cards'} · {view.scores[seatId] ?? 0}
    </span>
  );
}
