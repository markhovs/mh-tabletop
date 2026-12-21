import {
  type FinishedGame,
  type Owl as OwlParts,
  owlFor,
  tallyOf,
} from '@mh-tabletop/platform';

import { Owl } from './Owl';

export interface TallyProps {
  /** The games finished at the table, as the room view gives them. */
  games: readonly FinishedGame[];
  seats: readonly { id: string; name: string; owl: OwlParts }[];
  /** Whose screen it is, or `null` for someone who watches. */
  you: string | null;
}

/** How everyone has done at this table: games won and played, most wins first. */
export function Tally({ games, seats, you }: TallyProps) {
  const rows = tallyOf(games, seats);
  const owlOf = (id: string) => seats.find((s) => s.id === id)?.owl ?? owlFor(id);
  return (
    <table
      aria-label="Score at this table"
      className="w-full max-w-md border-collapse text-left"
    >
      <thead>
        <tr className="border-b border-ink/30 text-sm text-ink-muted">
          <th scope="col" className="px-2 pb-1.5 font-semibold">
            Player
          </th>
          <th scope="col" className="px-2 pb-1.5 text-right font-semibold">
            Won
          </th>
          <th scope="col" className="px-2 pb-1.5 text-right font-semibold">
            Played
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.id}
            className={[
              'border-b border-ink/10',
              row.id === you ? 'bg-accent/15' : '',
              row.here ? '' : 'opacity-55 grayscale',
            ].join(' ')}
          >
            <th scope="row" className="px-2 py-1.5 font-semibold">
              <span className="flex items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-black/20">
                  <Owl owl={owlOf(row.id)} className="size-[90%]" />
                </span>
                <span className="truncate">{row.id === you ? 'You' : row.name}</span>
                {row.here ? null : ' '}
                {row.here ? null : (
                  <span className="text-sm font-normal text-ink-muted italic">left</span>
                )}
              </span>
            </th>
            <td className="px-2 py-1.5 text-right text-xl font-extrabold tabular-nums">
              {row.won}
            </td>
            <td className="px-2 py-1.5 text-right text-ink-muted tabular-nums">
              {row.played}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
