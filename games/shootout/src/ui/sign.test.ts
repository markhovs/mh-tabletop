import { describe, expect, it } from 'vitest';

import { cards } from '../content/cards';
import { refusals } from '../content/messages';
import { buttons, hints, signs } from '../content/signs';
import { shootout } from '../rules';
import { does, givesIn, plays, type TestSeat, table } from '../testing';
import type { ShootoutState } from '../types';
import type { Focus } from './play';
import { bill, sign } from './sign';

const names: Record<string, string> = { ana: 'Ana', ben: 'Ben', cy: 'Cy', dana: 'Dana' };
const nameOf = (id: string) => names[id] ?? '?';
const four = (ana: TestSeat, ben: TestSeat = {}, cy: TestSeat = {}) =>
  table({ ana, ben, cy, dana: {} });
const says = (s: ShootoutState, id: string | null, focus: Focus | null = null) =>
  sign(shootout.viewFor(s, id), focus, nameOf);
const shows = (s: ShootoutState, id: string, focus: Focus | null = null) =>
  bill(shootout.viewFor(s, id), focus, nameOf);
const labels = (s: ShootoutState, id: string, focus: Focus | null = null) =>
  shows(s, id, focus)?.buttons.map(({ label }) => label);
const card = (id: string): Focus => ({ on: 'card', card: id });

describe('the sign', () => {
  it('says whose turn it is', () => {
    const s = four({});
    expect([says(s, 'ana'), says(s, 'ben'), says(s, null)]).toEqual([
      'Your turn',
      'Ana is playing',
      'Ana is playing',
    ]);
  });

  it('says who shoots at whom, for each of them and everyone else', () => {
    const s = plays(
      four({ character: 'two-dodges', hand: ['shot'] }, { hand: ['dodge', 'dodge'] }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    expect(says(s, 'ben')).toBe('Ana shoots at you. It takes 2 dodges');
    expect(says(s, 'ana')).toBe('You shoot at Ben. It takes 2 dodges');
    expect(says(s, 'cy')).toBe('Ana shoots at Ben. It takes 2 dodges');
    const one = does(s, 'ben', { type: 'answer', card: 'dodge-0' });
    expect(says(one, 'ben')).toBe('Ana shoots at you');
  });

  it('counts what you have to discard, and what would still save you', () => {
    const s = does(four({ lives: 1, hand: ['shot', 'duel', 'beer'] }), 'ana', {
      type: 'end',
    });
    expect(says(s, 'ana')).toBe('Discard 2 cards');
    expect(says(s, 'ben')).toBe('Ana discards');
    const hit = givesIn(
      plays(four({ hand: ['shot'] }, { lives: 1, hand: ['beer'] }), 'ana', 'shot', {
        target: 'ben',
      }),
      'ben',
    );
    expect(says(hit, 'ben')).toBe('You’re going down! Drink a beer');
    expect(says(hit, 'cy')).toBe('Ben is going down');
  });

  it('discards what was chosen, once it is as many as there are too many', () => {
    const s = does(four({ lives: 1, hand: ['shot', 'duel', 'beer'] }), 'ana', {
      type: 'end',
    });
    const none = shows(s, 'ana', null);
    expect(none?.title).toBe('Discard 2 cards');
    // Ending too soon can be taken back, quietly beside the answer that matters.
    expect(none?.buttons).toEqual([
      { label: buttons.discardThem, to: null },
      { label: buttons.keepPlaying, to: { send: { type: 'keep-playing' } }, quiet: true },
    ]);
    const one = shows(s, 'ana', { on: 'discard', cards: ['beer-0'] });
    expect(one?.title).toBe('Discard 1 more');
    expect(one?.buttons[0]?.to).toBeNull();
    const two = shows(s, 'ana', { on: 'discard', cards: ['beer-0', 'duel-0'] });
    expect(two?.title).toBe('Discard 2 cards');
    expect(two?.buttons[0]).toEqual({
      label: buttons.discardThem,
      to: { send: { type: 'discard', cards: ['beer-0', 'duel-0'] } },
    });
    const last = does(four({ lives: 1, hand: ['shot', 'beer'] }), 'ana', { type: 'end' });
    expect(shows(last, 'ana', { on: 'discard', cards: ['beer-0'] })?.buttons[0]).toEqual({
      label: buttons.discard,
      to: { send: { type: 'discard', cards: ['beer-0'] } },
    });
  });

  it('says what a flipped card has to be', () => {
    const s = table(
      { ana: { character: 'two-flips', table: ['dynamite'] }, ben: {}, cy: {}, dana: {} },
      { at: 'begin' },
    );
    expect(says(s, 'ana')).toBe(signs.flipped.dynamite(null));
    expect(says(s, 'ben')).toBe('Ana holds the dynamite');
  });

  it('always starts with a capital letter and has no gaps', () => {
    const duel = plays(four({ hand: ['duel'] }, { hand: ['shot'] }), 'ana', 'duel', {
      target: 'ben',
    });
    const ambush = plays(four({ hand: ['ambush'] }, { hand: ['shot'] }), 'ana', 'ambush');
    const store = plays(four({ hand: ['store'] }), 'ana', 'store');
    for (const s of [duel, ambush, store]) {
      for (const id of ['ana', 'ben', 'cy', null]) {
        expect(says(s, id)).toMatch(/^[A-Z][^?]*\??$/);
        expect(says(s, id)).not.toContain('null');
      }
    }
  });
});

describe('the bill under a card you hold up', () => {
  it('is what the card does, with the button that plays it', () => {
    const s = four({ hand: ['stagecoach'] });
    expect(shows(s, 'ana', card('stagecoach-0'))).toEqual({
      card: 'stagecoach-0',
      title: cards.stagecoach.name,
      text: cards.stagecoach.text,
      hint: null,
      buttons: [
        { label: buttons.play, to: { send: { type: 'play', card: 'stagecoach-0' } } },
      ],
    });
  });

  it('says to aim where it needs a target, and why it can’t be played if it can’t', () => {
    const s = four({ hand: ['shot', 'dodge', 'barrel'], table: ['barrel'] });
    expect(shows(s, 'ana', card('shot-0'))).toMatchObject({
      hint: hints.aim,
      buttons: [],
    });
    expect(shows(s, 'ana', card('barrel-0'))).toMatchObject({
      hint: refusals.have_one,
      buttons: [],
    });
    // Off turn it is only there to read.
    const other = four({}, { hand: ['shot'] });
    expect(shows(other, 'ben', card('shot-0'))).toMatchObject({
      hint: null,
      buttons: [],
    });
  });

  it('names the button after what comes of it', () => {
    const tooMany = does(four({ lives: 1, hand: ['shot', 'beer'] }), 'ana', {
      type: 'end',
    });
    expect(labels(tooMany, 'ana', card('beer-0'))).toEqual([buttons.discard]);
    const store = plays(four({ hand: ['store'] }), 'ana', 'store');
    const [open = ''] = shootout.viewFor(store, 'ana').asking?.open ?? [];
    expect(labels(store, 'ana', card(open))).toEqual([buttons.take]);
    expect(labels(store, 'ben', card(open))).toEqual([]);
    const three = table(
      { ana: { character: 'best-of-three' }, ben: {}, cy: {}, dana: {} },
      { at: 'begin', deck: ['beer'] },
    );
    expect(labels(three, 'ana', card('beer-0'))).toEqual([buttons.putBack]);
  });

  it('is the chosen card of someone else’s, once there is one', () => {
    const s = four({ hand: ['steal'] }, { hand: ['shot', 'shot'], table: ['scope'] });
    const taking = (take: string | null): Focus => ({
      on: 'take',
      card: 'steal-0',
      target: 'ben',
      take,
    });
    expect(shows(s, 'ana', taking(null))).toBeNull();
    expect(says(s, 'ana', taking(null))).toBe('Which of Ben’s cards?');
    expect(shows(s, 'ana', taking('scope-0'))).toMatchObject({
      title: cards.scope.name,
      buttons: [{ label: buttons.steal }],
    });
    expect(shows(s, 'ana', taking('hand'))).toMatchObject({
      card: null,
      text: hints.anyFromHand(2),
      buttons: [
        {
          to: { send: { type: 'play', card: 'steal-0', target: 'ben', take: 'hand' } },
        },
      ],
    });
  });
});

describe('the bill when you are asked something', () => {
  it('offers the barrel and taking the hit', () => {
    const s = plays(four({ hand: ['shot'] }, { table: ['barrel'] }), 'ana', 'shot', {
      target: 'ben',
    });
    expect(shows(s, 'ben')).toMatchObject({ card: null, title: 'Ana shoots at you' });
    expect(labels(s, 'ben')).toEqual([buttons.barrel, buttons.takeTheHit]);
    expect(shows(s, 'cy')).toBeNull();
    expect(shows(s, 'ana')).toBeNull();
  });

  it('is not there on an ordinary turn', () => {
    expect(shows(four({ hand: ['shot'] }), 'ana')).toBeNull();
  });

  it('offers where the first card of a turn can come from', () => {
    const digger = table(
      { ana: { character: 'first-from-discard' }, ben: {}, cy: {}, dana: {} },
      { at: 'begin', discard: ['beer'] },
    );
    expect(labels(digger, 'ana')).toEqual([buttons.fromDeck, buttons.fromDiscard]);
    const finch = table(
      {
        ana: { character: 'first-from-hand' },
        ben: { hand: ['shot'] },
        cy: {},
        dana: {},
      },
      { at: 'begin' },
    );
    expect(labels(finch, 'ana')).toEqual([buttons.fromDeck]);
  });

  it('lets two cards pay for a life, from any of them or on the last chance', () => {
    const s = four({ character: 'heal', lives: 2, hand: ['shot', 'dodge'] });
    expect(labels(s, 'ana', card('dodge-0'))).toEqual([buttons.payForLife]);
    const none = shows(s, 'ana', { on: 'heal', cards: ['dodge-0'] });
    expect(none).toMatchObject({ title: signs.payForLife });
    expect(none?.buttons).toEqual([
      { label: buttons.gainLife, to: null },
      { label: buttons.neverMind, to: { focus: null }, quiet: true },
    ]);
    expect(
      shows(s, 'ana', { on: 'heal', cards: ['dodge-0', 'shot-0'] })?.buttons[0],
    ).toEqual({
      label: buttons.gainLife,
      to: { send: { type: 'heal', cards: ['dodge-0', 'shot-0'] } },
    });
    const dying = givesIn(
      plays(
        four({ hand: ['shot'] }, { character: 'heal', lives: 1, hand: ['duel', 'shot'] }),
        'ana',
        'shot',
        { target: 'ben' },
      ),
      'ben',
    );
    expect(labels(dying, 'ben')).toEqual([buttons.payForLife, buttons.goDown]);
  });
});
