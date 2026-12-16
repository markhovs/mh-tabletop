import type { ResultProps } from '@mh-tabletop/ui';

import type { SandboxView } from '../types';

export function Result({ view, room }: ResultProps<SandboxView>) {
  const winners = view.winners ?? [];
  const names = winners.map(
    (id) => room.seats.find((s) => s.id === id)?.name ?? 'Someone',
  );
  const best = winners[0] === undefined ? 0 : (view.scores[winners[0]] ?? 0);
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <h2 className="font-display text-3xl font-extrabold">
        {names.join(' and ')} {names.length === 1 ? 'wins' : 'win'}
      </h2>
      <p className="text-ink-muted">{best} points</p>
    </div>
  );
}
