import { sandboxGame } from '@mh-tabletop/game-sandbox';
import type { GameModule } from '@mh-tabletop/platform';

/** Every game the server can host, by id. */
export const GAMES: Readonly<Record<string, GameModule<unknown, unknown, unknown>>> = {
  sandbox: sandboxGame as GameModule<unknown, unknown, unknown>,
};
