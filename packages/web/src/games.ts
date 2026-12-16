import { theme as sandboxTheme } from '@mh-tabletop/game-sandbox/theme';
import type { GameUi } from '@mh-tabletop/ui';
import type { GameTheme } from '@mh-tabletop/ui/theme';

/**
 * What the home shelf and host screen know about a game before its code loads.
 * Player counts and timer support repeat the rules on purpose, so the rules
 * stay out of the home page; a test checks they agree.
 */
export interface GameEntry {
  id: string;
  title: string;
  tagline: string;
  minPlayers: number;
  maxPlayers: number;
  /** A rough length, such as "10 min". */
  minutes: string;
  theme: GameTheme;
  /** Whether the rules can move for a player whose time runs out. */
  timers: boolean;
  /** Shown on the shelf only in development builds. */
  devOnly: boolean;
  load(): Promise<{ default: GameUi<unknown, unknown> }>;
}

/**
 * Registers one game. A game's UI is typed by its own view and intents; the
 * registry holds every game alike, so this is the one place that forgets them.
 */
export function game<V, I>(
  entry: Omit<GameEntry, 'load'> & { load(): Promise<{ default: GameUi<V, I> }> },
): GameEntry {
  return entry as unknown as GameEntry;
}

export const GAMES: readonly GameEntry[] = [
  game({
    id: 'sandbox',
    title: 'Sandbox',
    tagline: 'A practice table for trying OwlGames out.',
    minPlayers: 2,
    maxPlayers: 8,
    minutes: '5 min',
    theme: sandboxTheme,
    timers: true,
    devOnly: true,
    load: () => import('@mh-tabletop/game-sandbox/ui'),
  }),
];

const byId = new Map(GAMES.map((g) => [g.id, g]));

export const gameEntry = (id: string): GameEntry | undefined => byId.get(id);

/** The games to offer; development-only ones only in development. */
export const shelf = (dev: boolean): readonly GameEntry[] =>
  GAMES.filter((g) => dev || !g.devOnly);
