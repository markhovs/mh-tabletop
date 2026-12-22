import { describe, expect, it } from 'vitest';

import { cards } from '../../content/cards';
import type { CardKind } from '../../types';
import { isGun } from '../guns';
import { heardKinds, savingKinds } from './signatures';

describe('the sound of a card', () => {
  it('is its own for every card: as it lands, as it shoots, or as it saves someone', () => {
    const own = new Set<CardKind>([...heardKinds, ...savingKinds]);
    const plain = (Object.keys(cards) as CardKind[]).filter(
      (kind) => !own.has(kind) && !isGun(kind),
    );
    // Fired from the weapon, flying past, and one long burst: each has a sound besides.
    expect(plain).toEqual(['shot', 'dodge', 'gatling']);
  });
});
