import type { GameOptions, PlayerId } from '@mh-tabletop/platform';
import { fuzzGame } from '@mh-tabletop/platform/testing';
import { describe, expect, it } from 'vitest';

import { characters } from './content/characters';
import { buildDeck } from './deck';
import { checked } from './fuzzing';
import { setsOf } from './options';
import { shootout } from './rules';
import type { CharacterId } from './types';

/** The rules, with the first player this character from the start of the game. */
const withCharacter = (character: CharacterId) => ({
  ...shootout,
  create(players: readonly PlayerId[], seed: string, chosen: GameOptions) {
    const s = shootout.create(players, `${seed}:${character}`, chosen);
    const first = s.people[players[0] ?? ''];
    if (first === undefined) throw new Error('nobody at the table');
    const other = Object.values(s.people).find(
      (p) => p !== first && p.character === character,
    );
    if (other !== undefined) other.character = first.character;
    first.character = character;
    first.maxLives = characters[character].lives + (first.role === 'sheriff' ? 1 : 0);
    first.lives = first.maxLives;
    return s;
  },
});

describe('random games with each Cowtown character', () => {
  const cowtown = (Object.keys(characters) as CharacterId[]).filter(
    (id) => characters[id].set === 'cowtown',
  );
  const options = { cowtown: true };
  const deck = buildDeck(false, setsOf(options)).sort();

  it.each(cowtown)(
    'with %s at the table lose no card, finish, and replay exactly',
    (character) => {
      for (const players of [3, 5, 8]) {
        expect(() =>
          fuzzGame(checked(deck, withCharacter(character)), {
            games: 8,
            players,
            seed: `forced-${players}`,
            options,
          }),
        ).not.toThrow();
      }
    },
  );
});
