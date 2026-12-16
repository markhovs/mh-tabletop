import { themeStyle } from '@mh-tabletop/ui/theme';
import { Link } from '@tanstack/react-router';

import { shelf } from '../games';

/** The games on offer, each tile in its own colours. */
export function Shelf() {
  const games = shelf(import.meta.env.DEV);
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-lg font-bold">Games</h2>
      {games.length === 0 ? (
        <p className="text-ink-muted">The first games are on their way.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {games.map((game) => (
            <li key={game.id} style={themeStyle(game.theme)}>
              <Link
                to="/new/$gameId"
                params={{ gameId: game.id }}
                className="felt flex min-h-24 flex-col justify-end gap-1 rounded-2xl border border-ink/15 p-4 shadow-[0_10px_30px_rgb(0_0_0/0.35)] [background-attachment:scroll] focus-visible:ring-4 focus-visible:ring-accent/60 focus-visible:outline-none"
              >
                <span className="font-display text-xl font-extrabold">{game.title}</span>
                <span className="text-sm text-ink-muted">{game.tagline}</span>
                <span className="text-xs text-ink-muted">
                  {game.minPlayers}–{game.maxPlayers} players · {game.minutes}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
