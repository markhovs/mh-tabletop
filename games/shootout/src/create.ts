import {
  createRng,
  type GameOptions,
  type PlayerId,
  readOptions,
} from '@mh-tabletop/platform';

import { type Carried, nextSheriff } from './carry';
import { characters } from './content/characters';
import { deal } from './content/roles';
import { buildDeck } from './deck';
import { options, setsOf } from './options';
import type { CharacterId, Person, Role, ShootoutState } from './types';

const isDealt = (count: number): count is keyof typeof deal => Object.hasOwn(deal, count);

/**
 * Deals roles, characters and hands. The sheriff has one life more, and begins;
 * three play without one, and the deputy begins.
 * Who was who in the game before only matters if the host wants it to.
 */
export function create(
  players: readonly PlayerId[],
  seed: string,
  chosen: GameOptions,
  carried: Carried | null = null,
): ShootoutState {
  if (!isDealt(players.length)) throw new Error(`no roles for ${players.length} players`);
  const rng = createRng(seed);
  const counts = deal[players.length];
  const roles = rng.shuffle(
    (Object.keys(counts) as Role[]).flatMap((role) =>
      Array.from({ length: counts[role] }, () => role),
    ),
  );
  const { simple, keep, around } = readOptions(options, chosen);
  const sets = setsOf(chosen);
  const inGame = (character: CharacterId) =>
    Object.hasOwn(characters, character) && sets.includes(characters[character].set);
  const badge = roles.includes('sheriff') && around && carried !== null;
  const turn = badge ? nextSheriff(players, carried) : null;
  if (turn !== null) {
    // They swap with whoever was dealt it, so the rest is still up to chance.
    const [from, to] = [roles.indexOf('sheriff'), players.indexOf(turn)];
    roles[from] = roles[to] ?? 'sheriff';
    roles[to] = 'sheriff';
  }
  const last = keep ? carried : null;
  // A character no longer in the game, after an update or with other sets, can't be kept.
  const stays = (id: PlayerId) => {
    const character = last?.survivors.includes(id) ? last.characters[id] : undefined;
    return character !== undefined && inGame(character) ? character : undefined;
  };
  const kept = players.map(stays);
  const cast = rng
    .shuffle((Object.keys(characters) as CharacterId[]).filter(inGame))
    .filter((character) => !kept.includes(character));
  const deck = rng.shuffle(buildDeck(simple, sets));
  /** A character nobody has, and not the one they just had. */
  const drawn = (id: PlayerId) => {
    const index = cast.findIndex((character) => character !== last?.characters[id]);
    return cast.splice(index, 1)[0];
  };

  const people: Record<PlayerId, Person> = {};
  for (const [i, id] of players.entries()) {
    const role = roles[i];
    const character = kept[i] ?? drawn(id);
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
  // The sheriff begins, or with three, who play without one, the deputy.
  const first = roles.includes('sheriff') ? 'sheriff' : 'deputy';
  const starter = players[roles.indexOf(first)];
  if (starter === undefined) throw new Error(`no ${first}`);
  return {
    players: [...players],
    people,
    deck,
    discard: [],
    turn: { player: starter, number: 0, shots: 0, laid: [], used: 0 },
    steps: [{ t: 'begin', player: starter }],
    waits: 0,
    seed,
    chances: 0,
    log: [],
    logged: 0,
    won: null,
  };
}
