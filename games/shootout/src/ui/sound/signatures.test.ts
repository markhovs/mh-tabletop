import { describe, expect, it } from 'vitest';

import { cards } from '../../content/cards';
import type { CardKind } from '../../types';
import { isGun } from '../guns';
import { heardAs, heardKinds, savingKinds } from './signatures';

const kinds = Object.keys(cards) as CardKind[];

describe('the sound of a card', () => {
  it('is its own for every card: as it lands, as it shoots, or as it saves someone', () => {
    const own = new Set<CardKind>([...heardKinds, ...savingKinds]);
    const plain = kinds.filter((kind) => !own.has(kind) && !isGun(kind));
    // Fired from the weapon, flying past, and one long burst: each has a sound besides.
    expect(plain).toEqual(['shot', 'dodge', 'gatling']);
  });

  it('is heard as it is laid for all that stay, but for those that wait to be used', () => {
    const waiting = kinds.filter((kind) => cards[kind].stays && !heardAs(kind, 'laid'));
    expect(waiting).toEqual([
      'can-can',
      'canteen',
      'covered-wagon',
      'derringer',
      'howitzer',
      'knife',
      'pepperbox',
      'mail-rider',
    ]);
    // Then they are heard: as themselves, or as their shot.
    expect(waiting.filter((kind) => !heardAs(kind, 'played') && !isGun(kind))).toEqual(
      [],
    );
  });

  it('is heard from every card on the table that cancels a shot, and the barrel', () => {
    const shields = kinds.filter((kind) => cards[kind].use === 'any');
    expect([...savingKinds].sort()).toEqual([...shields, 'barrel', 'sidestep'].sort());
  });
});
