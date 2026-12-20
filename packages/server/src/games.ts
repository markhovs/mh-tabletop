import { sandboxGame } from '@mh-tabletop/game-sandbox';
import { shootout } from '@mh-tabletop/game-shootout';
import type { GameModule } from '@mh-tabletop/platform';

type AnyGame = GameModule<unknown, unknown, unknown>;

/** Every game the server can host, by id. */
const GAMES: ReadonlyMap<string, AnyGame> = new Map([
  ['sandbox', sandboxGame as AnyGame],
  ['shootout', shootout as AnyGame],
]);

export const gameById = (id: string): AnyGame | undefined => GAMES.get(id);
