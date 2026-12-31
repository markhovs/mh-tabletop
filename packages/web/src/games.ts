import '@mh-tabletop/game-mutiny/title.css';
import '@mh-tabletop/game-shootout/title.css';
import '@mh-tabletop/game-skyfolk/title.css';
import '@mh-tabletop/game-temple/title.css';

import { game as mutiny } from '@mh-tabletop/game-mutiny/about';
import {
  defaults as mutinyDefaults,
  options as mutinyOptions,
} from '@mh-tabletop/game-mutiny/options';
import mutinyPicture from '@mh-tabletop/game-mutiny/shelf.webp';
import { theme as mutinyTheme } from '@mh-tabletop/game-mutiny/theme';
import { options as sandboxOptions } from '@mh-tabletop/game-sandbox/options';
import { theme as sandboxTheme } from '@mh-tabletop/game-sandbox/theme';
import { game as shootout } from '@mh-tabletop/game-shootout/about';
import {
  defaults as shootoutDefaults,
  options as shootoutOptions,
  players as shootoutPlayers,
} from '@mh-tabletop/game-shootout/options';
import shootoutPicture from '@mh-tabletop/game-shootout/shelf.webp';
import { theme as shootoutTheme } from '@mh-tabletop/game-shootout/theme';
import { game as skyfolk } from '@mh-tabletop/game-skyfolk/about';
import { options as skyfolkOptions } from '@mh-tabletop/game-skyfolk/options';
import skyfolkPicture from '@mh-tabletop/game-skyfolk/shelf.webp';
import { theme as skyfolkTheme } from '@mh-tabletop/game-skyfolk/theme';
import { game as temple } from '@mh-tabletop/game-temple/about';
import { options as templeOptions } from '@mh-tabletop/game-temple/options';
import templePicture from '@mh-tabletop/game-temple/shelf.webp';
import { theme as templeTheme } from '@mh-tabletop/game-temple/theme';
import type {
  GameOption,
  GameOptions,
  PlayerRange,
  RoomSettings,
} from '@mh-tabletop/platform';
import type { GameSettings, GameUi } from '@mh-tabletop/ui';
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
  /** The fewest and most any table seats, whatever its options. */
  minPlayers: number;
  maxPlayers: number;
  /** How many may play with these options, where they change it: the rules' own. */
  players?(options: GameOptions): PlayerRange;
  /** A rough length, such as "10 min". */
  minutes: string;
  /** The picture on its tile on the shelf, 16:9. */
  picture?: string;
  theme: GameTheme;
  /** Whether the rules can move for a player whose time runs out. */
  timers: boolean;
  /** What the host can choose: the rules' own list. */
  options: readonly GameOption[];
  /** The game's own form for them, in place of the plain controls. */
  settings?(): Promise<{ default: GameSettings }>;
  /** What a new table begins with, as the rules suggest. */
  defaults?: Partial<RoomSettings>;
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
    id: 'shootout',
    title: shootout.title,
    tagline: shootout.tagline,
    minPlayers: 3,
    maxPlayers: 8,
    players: shootoutPlayers,
    minutes: '30 min',
    picture: shootoutPicture,
    theme: shootoutTheme,
    timers: true,
    options: shootoutOptions,
    defaults: shootoutDefaults,
    devOnly: false,
    load: () => import('@mh-tabletop/game-shootout/ui'),
  }),
  game({
    id: 'temple',
    title: temple.title,
    tagline: temple.tagline,
    minPlayers: 3,
    maxPlayers: 10,
    minutes: '15 min',
    picture: templePicture,
    theme: templeTheme,
    timers: true,
    options: templeOptions,
    devOnly: false,
    load: () => import('@mh-tabletop/game-temple/ui'),
  }),
  game({
    id: 'mutiny',
    title: mutiny.title,
    tagline: mutiny.tagline,
    minPlayers: 2,
    maxPlayers: 6,
    minutes: '15 min',
    picture: mutinyPicture,
    theme: mutinyTheme,
    timers: true,
    options: mutinyOptions,
    defaults: mutinyDefaults,
    devOnly: false,
    load: () => import('@mh-tabletop/game-mutiny/ui'),
  }),
  game({
    id: 'skyfolk',
    title: skyfolk.title,
    tagline: skyfolk.tagline,
    minPlayers: 3,
    maxPlayers: 6,
    minutes: '75 min',
    picture: skyfolkPicture,
    theme: skyfolkTheme,
    timers: true,
    options: skyfolkOptions,
    settings: () => import('@mh-tabletop/game-skyfolk/settings'),
    devOnly: false,
    load: () => import('@mh-tabletop/game-skyfolk/ui'),
  }),
  game({
    id: 'sandbox',
    title: 'Sandbox',
    tagline: 'A practice table for trying OwlGames out.',
    minPlayers: 2,
    maxPlayers: 10,
    minutes: '5 min',
    theme: sandboxTheme,
    timers: true,
    options: sandboxOptions,
    // The tests play it too, at its own address.
    devOnly: true,
    load: () => import('@mh-tabletop/game-sandbox/ui'),
  }),
];

const byId = new Map(GAMES.map((g) => [g.id, g]));

export const gameEntry = (id: string): GameEntry | undefined => byId.get(id);

/** The games to offer; development-only ones only in development. */
export const shelf = (dev: boolean): readonly GameEntry[] =>
  GAMES.filter((g) => dev || !g.devOnly);
