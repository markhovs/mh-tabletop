import { mutiny } from '@mh-tabletop/game-mutiny';
import { sandboxGame } from '@mh-tabletop/game-sandbox';
import { shootout } from '@mh-tabletop/game-shootout';
import { skyfolk } from '@mh-tabletop/game-skyfolk';
import { temple } from '@mh-tabletop/game-temple';
import type { GameModule } from '@mh-tabletop/platform';

type AnyGame = GameModule<unknown, unknown, unknown>;

/** Every game the server can host, by id. */
const GAMES: ReadonlyMap<string, AnyGame> = new Map([
  ['sandbox', sandboxGame as AnyGame],
  ['shootout', shootout as AnyGame],
  ['temple', temple as AnyGame],
  ['mutiny', mutiny as AnyGame],
  ['skyfolk', skyfolk as AnyGame],
]);

export const gameById = (id: string): AnyGame | undefined => GAMES.get(id);
