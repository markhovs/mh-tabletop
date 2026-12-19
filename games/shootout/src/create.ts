import {
  createRng,
  type GameOptions,
  type PlayerId,
  readOptions,
} from '@mh-tabletop/platform';

import { characters } from './content/characters';
import { deal } from './content/roles';
import { buildDeck } from './deck';
import { options } from './options';
import type { CharacterId, Person, Role, ShootoutState } from './types';

const isDealt = (count: number): count is keyof typeof deal => Object.hasOwn(deal, count);

/** Deals roles, characters and hands. The sheriff has one life more, and begins. */
export function create(
  players: readonly PlayerId[],
  seed: string,
  chosen: GameOptions,
): ShootoutState {
  if (!isDealt(players.length)) throw new Error(`no roles for ${players.length} players`);
  const rng = createRng(seed);
  const counts = deal[players.length];
  const roles = rng.shuffle(
    (Object.keys(counts) as Role[]).flatMap((role) =>
      Array.from({ length: counts[role] }, () => role),
    ),
  );
  const cast = rng.shuffle(Object.keys(characters) as CharacterId[]);
  const deck = rng.shuffle(buildDeck(readOptions(options, chosen).simple));

  const people: Record<PlayerId, Person> = {};
  for (const [i, id] of players.entries()) {
    const role = roles[i];
    const character = cast[i];
    if (role === undefined || character === undefined) throw new Error('dealt too few');
    const maxLives = characters[character].lives + (role === 'sheriff' ? 1 : 0);
    people[id] = {
      role,
      character,
      lives: maxLives,
      maxLives,
      hand: deck.splice(0, maxLives),
      table: [],
      out: false,
    };
  }
  const sheriff = players[roles.indexOf('sheriff')];
  if (sheriff === undefined) throw new Error('no sheriff');
  return {
    players: [...players],
    people,
    deck,
    discard: [],
    turn: { player: sheriff, number: 0, shots: 0 },
    steps: [{ t: 'begin', player: sheriff }],
    waits: 0,
    seed,
    chances: 0,
    log: [],
    logged: 0,
    won: null,
  };
}
