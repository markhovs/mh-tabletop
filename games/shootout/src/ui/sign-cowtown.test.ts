import { describe, expect, it } from 'vitest';
import { characters } from '../content/characters';
import { refusals } from '../content/messages';
import { buttons, hints, signs } from '../content/signs';
import { shootout } from '../rules';
import { does, givesIn, held, plays, type TestSeat, table } from '../testing';
import type { ShootoutState } from '../types';
import type { Focus } from './play';
import { bill, sign } from './sign';

const names: Record<string, string> = { ana: 'Ana', ben: 'Ben', cy: 'Cy', dana: 'Dana' };
const nameOf = (id: string) => names[id] ?? '?';
const four = (
  ana: TestSeat,
  ben: TestSeat = {},
  cy: TestSeat = {},
  dana: TestSeat = {},
) => table({ ana, ben, cy, dana });
const says = (s: ShootoutState, id: string | null, focus: Focus | null = null) =>
  sign(shootout.viewFor(s, id), focus, nameOf);
const shows = (s: ShootoutState, id: string, focus: Focus | null = null) =>
  bill(shootout.viewFor(s, id), focus, nameOf);
const labels = (s: ShootoutState, id: string, focus: Focus | null = null) =>
  shows(s, id, focus)?.buttons.map(({ label }) => label);

describe('a card played with another', () => {
  it('asks for the other card first', () => {
    const s = four({ hand: ['long-shot', 'beer'] });
    const focus: Focus = { on: 'card', card: held(s, 'ana', 'long-shot') };
    expect(says(s, 'ana', focus)).toBe(signs.payWith('Long Shot'));
    expect(shows(s, 'ana', focus)?.hint).toBe(hints.payWith);
    const paid: Focus = { ...focus, pay: held(s, 'ana', 'beer') };
    expect(shows(s, 'ana', paid)?.hint).toBe(hints.aim);
  });
});

describe('a card that lies in front of you', () => {
  it('is used from the bill, or says why it can’t be yet', () => {
    const s = four({ table: ['mail-rider'] });
    const rider = held(s, 'ana', 'mail-rider');
    expect(labels(s, 'ana', { on: 'card', card: rider })).toEqual([buttons.use]);
    const laid = plays(four({ hand: ['mail-rider'] }), 'ana', 'mail-rider');
    const card = held(laid, 'ana', 'mail-rider');
    expect(shows(laid, 'ana', { on: 'card', card })?.hint).toBe(refusals.settling);
  });

  it('that cancels a shot is offered beside the barrel when you are shot at', () => {
    const s = plays(
      four({ hand: ['shot'] }, { hand: ['dodge'], table: ['barrel', 'sombrero'] }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    expect(labels(s, 'ben')).toEqual([
      buttons.barrel,
      buttons.cancelWith('Sombrero'),
      buttons.takeTheHit,
    ]);
  });
});

describe('the new questions', () => {
  it('Mimic Mae’s choice', () => {
    const s = table(
      {
        ana: { character: 'borrow' },
        ben: { character: 'heal' },
        cy: { character: 'swap' },
        dana: {},
      },
      { at: 'begin' },
    );
    expect([says(s, 'ana'), says(s, 'ben')]).toEqual([
      signs.borrow(null),
      signs.borrow('Ana'),
    ]);
    // What she would get is there to read before she takes it.
    const { name, text } = characters.heal;
    expect(shows(s, 'ana', { on: 'borrow', from: 'ben' })).toEqual({
      card: null,
      title: name,
      text,
      hint: hints.borrow('Ben'),
      buttons: [
        { label: buttons.borrow, to: { send: { type: 'borrow', character: 'heal' } } },
      ],
    });
  });

  it('a last chance that no beer can be, with only two left', () => {
    const gone = { out: true };
    const s = givesIn(
      plays(
        four(
          { hand: ['shot'] },
          { character: 'heal', lives: 1, hand: ['beer', 'scope'] },
          gone,
          gone,
        ),
        'ana',
        'shot',
        { target: 'ben' },
      ),
      'ben',
    );
    expect(says(s, 'ben')).toBe(signs.lastCards);
    expect(says(s, 'ana')).toBe(signs.lastChance('Ben', 1));
  });

  it('Generous Gideon handing out cards', () => {
    const s = table(
      { ana: { character: 'share-draw' }, ben: {}, cy: {}, dana: {} },
      { at: 'begin' },
    );
    expect([says(s, 'ana'), says(s, 'ben')]).toEqual([
      signs.give(null, 'Ben'),
      signs.give('Ana', 'Ben'),
    ]);
    const step = s.steps.at(-1);
    const card = step?.t === 'give' ? (step.cards[0] ?? '') : '';
    expect(labels(s, 'ana', { on: 'card', card })).toEqual([buttons.giveTo('Ben')]);
  });

  it('a brawl', () => {
    const s = plays(
      four({ hand: ['brawl', 'beer'] }, { hand: ['shot'], table: ['barrel'] }),
      'ana',
      'brawl',
      { pay: 'beer' },
    );
    expect([says(s, 'ana'), says(s, 'cy')]).toEqual([
      signs.brawl(null, 'Ben'),
      signs.brawl('Ana', 'Ben'),
    ]);
    expect(says(s, 'ben')).toBe('Ana picks a card you lose');
    expect(shows(s, 'ana', { on: 'card', card: 'hand' })?.title).toBe(hints.fromHand);
    expect(labels(s, 'ana', { on: 'card', card: 'hand' })).toEqual([buttons.thisCard]);
  });

  it('Lasso Lena’s draw', () => {
    const s = table(
      {
        ana: { character: 'draw-from-table' },
        ben: { table: ['barrel'] },
        cy: {},
        dana: {},
      },
      { at: 'begin' },
    );
    expect(says(s, 'ana')).toBe(signs.firstFromTable(null));
    expect(labels(s, 'ana')).toEqual([buttons.fromDeck]);
    const take: Focus = {
      on: 'take',
      card: null,
      target: 'ben',
      take: held(s, 'ben', 'barrel'),
    };
    expect(labels(s, 'ana', take)).toEqual([buttons.steal]);
    const own: Focus = { on: 'take', card: null, target: 'ana', take: null };
    expect(says(s, 'ana', own)).toBe(signs.takeOwn);
  });

  it('a last chance, counted in the beers that save whoever drinks them', () => {
    // Thirsty Theo gains two lives a beer: three lives short is two beers.
    const s = table(
      {
        ana: {
          character: 'double-beer',
          lives: 1,
          hand: ['beer', 'beer'],
          table: ['dynamite'],
        },
        ben: {},
        cy: {},
        dana: {},
      },
      { at: 'begin', deck: ['2♠'] },
    );
    expect(says(s, 'ana')).toBe(signs.lastChance(null, 2));
    expect(says(s, 'ben')).toBe(signs.lastChance('Ana', 2));
  });

  it('cards to discard, counted to the hand someone may keep', () => {
    const many = Array(12).fill('shot');
    const s = does(four({ character: 'keep-ten', lives: 2, hand: many }), 'ana', {
      type: 'end',
    });
    expect(says(s, 'ana')).toBe(signs.tooMany(null, 2));
  });
});

describe('an ability', () => {
  it('asks for what it costs, and backs out', () => {
    const s = four({ character: 'any-store', hand: ['beer'] });
    const none: Focus = { on: 'ability', cards: [] };
    expect(says(s, 'ana', none)).toBe(signs.ability['any-store']());
    expect(labels(s, 'ana', none)).toEqual([buttons.neverMind]);
    const one: Focus = { on: 'ability', cards: [held(s, 'ana', 'beer')] };
    expect(labels(s, 'ana', one)).toEqual([buttons.openStore, buttons.neverMind]);
  });

  it('that costs a life asks first', () => {
    const s = four({ character: 'life-for-cards' });
    const none: Focus = { on: 'ability', cards: [] };
    expect(says(s, 'ana', none)).toBe(signs.ability['life-for-cards']());
    expect(shows(s, 'ana', none)?.buttons).toEqual([
      { label: buttons.giveUpLife, to: { send: { type: 'ability' } } },
      { label: buttons.neverMind, to: { focus: null }, quiet: true },
    ]);
  });

  it('that shoots waits for a player, not a button', () => {
    const s = four({ character: 'two-for-shot', hand: ['beer', 'dodge'] });
    const both: Focus = {
      on: 'ability',
      cards: [held(s, 'ana', 'beer'), held(s, 'ana', 'dodge')],
    };
    expect(says(s, 'ana', both)).toBe(signs.ability['two-for-shot'](2));
    expect(labels(s, 'ana', both)).toEqual([buttons.neverMind]);
  });
});
