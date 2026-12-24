import { describe, expect, it } from 'vitest';

import { characters } from '../content/characters';
import { events } from '../content/events';
import { refusals } from '../content/messages';
import { buttons, hints, questions, signs, suitNames } from '../content/signs';
import { shootout } from '../rules';
import { does, ends, held, plays, type TestSeat, table } from '../testing';
import type { EventId, ShootoutState } from '../types';
import type { Focus } from './play';
import { bill, sign } from './sign';

const names: Record<string, string> = { ana: 'Ana', ben: 'Ben', cy: 'Cy', dana: 'Dana' };
const nameOf = (id: string) => names[id] ?? '?';
const see = (s: ShootoutState, id: string | null) => shootout.viewFor(s, id);
const says = (s: ShootoutState, id: string | null, focus: Focus | null = null) =>
  sign(see(s, id), focus, nameOf);
const shows = (s: ShootoutState, id: string, focus: Focus | null = null) =>
  bill(see(s, id), focus, nameOf);
const labels = (s: ShootoutState, id: string, focus: Focus | null = null) =>
  shows(s, id, focus)?.buttons.map(({ label }) => label);

const under = (
  event: EventId,
  ana: TestSeat = {},
  more: Record<string, TestSeat> = {},
  at: 'play' | 'begin' = 'begin',
) =>
  table(
    { ana: { character: 'heal', ...ana }, ben: {}, cy: {}, dana: {}, ...more },
    { event, at },
  );
/** The end of Dana's turn, with the last round's `event` about to come. */
const brings = (event: EventId, more: Record<string, TestSeat> = {}) =>
  ends(
    table(
      { ana: {}, ben: {}, cy: {}, dana: {}, ...more },
      { turn: 'dana', coming: [event] },
    ),
  );

describe('what an event asks', () => {
  it('a suit, with a button for each', () => {
    const s = under('handcuffs');
    expect(shows(s, 'ana')).toMatchObject({ ...questions.suit, asking: true });
    expect(labels(s, 'ana')).toEqual(
      ['♠', '♥', '♣', '♦'].map((x) => suitNames[x as '♠']),
    );
    expect(shows(s, 'ana')?.buttons[1]).toMatchObject({
      suit: '♥',
      to: { send: { type: 'name', suit: '♥' } },
    });
    expect(says(s, 'ben')).toBe(signs.namesSuit('Ana'));
    const named = does(s, 'ana', { type: 'name', suit: '♥' });
    expect(says(named, 'ana')).toBe(signs.onlySuit('♥'));
    expect(says(named, 'ben')).toBe(signs.turn('Ana'));
  });

  it('a colour, and then another or to stop', () => {
    const s = table(
      { ana: { character: 'heal' }, ben: {}, cy: {}, dana: {} },
      { event: 'red-or-black', at: 'begin', deck: ['K♥', '2♠'] },
    );
    expect(shows(s, 'ana')?.title).toBe(questions.guess.title);
    expect(labels(s, 'ana')?.slice(0, 2)).toEqual([buttons.red, buttons.black]);
    const right = does(s, 'ana', { type: 'guess', colour: 'red' });
    expect(shows(right, 'ana')?.title).toBe(questions.guessAgain.title);
    expect(labels(right, 'ana')).toEqual([buttons.red, buttons.black, buttons.stop]);
    expect(says(right, 'ben')).toBe(signs.guesses('Ana'));
  });

  it('whether to become someone else, and shows who', () => {
    const s = under('fresh-start', { spare: 'many-shots' });
    const { name, text } = characters['many-shots'];
    expect(shows(s, 'ana')).toMatchObject({
      title: questions.become(name, text).title,
      text: questions.become(name, text).text,
      portrait: 'many-shots',
    });
    expect(labels(s, 'ana')).toEqual([buttons.become, buttons.stay]);
    expect(says(s, 'ben')).toBe(signs.becomes('Ana'));
  });

  it('whether to give a life away', () => {
    const s = under('blood-brothers', {}, { ben: { lives: 2 } });
    expect(shows(s, 'ana')).toMatchObject(questions.giveLife);
    expect(labels(s, 'ana')).toEqual([buttons.keepIt]);
    expect(says(s, 'ben')).toBe(signs.givesLife('Ana'));
  });

  it('a life or cards', () => {
    const s = under('strong-drink', { lives: 2 });
    expect(shows(s, 'ana')?.title).toBe(questions.drink.title);
    expect(labels(s, 'ana')).toEqual([buttons.gainLife, buttons.drawCards]);
    // Whoever draws in a way of their own still chooses where from.
    const own = table(
      {
        ana: { character: 'first-from-discard', lives: 2 },
        ben: {},
        cy: {},
        dana: {},
      },
      { event: 'strong-drink', at: 'begin', discard: ['beer'] },
    );
    expect(labels(own, 'ana')).toEqual([
      buttons.gainLife,
      buttons.fromDeck,
      buttons.fromDiscard,
    ]);
  });

  it('a life, or cards from wherever they can come', () => {
    const drinks = (character: 'first-from-hand' | 'draw-from-table' | 'heal') =>
      shows(
        under(
          'strong-drink',
          { character, lives: 2 },
          { ben: { hand: ['beer'], table: ['scope'] } },
        ),
        'ana',
      )?.text;
    expect(drinks('first-from-hand')).toBe(signs.firstFromHand(null));
    expect(drinks('draw-from-table')).toBe(signs.firstFromTable(null));
    expect(drinks('heal')).toBeNull();
  });

  it('which cards to swap, as many as you like', () => {
    const s = under('fresh-horses', { hand: ['shot', 'beer'] });
    expect(shows(s, 'ana')).toMatchObject(questions.swap);
    expect(shows(s, 'ana')?.buttons).toEqual([
      { label: buttons.swap(0), to: null },
      { label: buttons.keepAll, to: { send: { type: 'pass' } }, quiet: true },
    ]);
    const cards = see(s, 'ana').hand.slice(0, 2);
    expect(shows(s, 'ana', { on: 'swap', cards })?.buttons[0]).toEqual({
      label: buttons.swap(2),
      to: { send: { type: 'swap', cards } },
    });
    expect(says(s, 'ben')).toBe(signs.swaps('Ana'));
  });

  it('which green card to give up', () => {
    const s = brings('gang', { dana: { table: ['barrel', 'scope'] } });
    expect(shows(s, 'dana')).toMatchObject({ ...questions.shed, buttons: [] });
    expect(says(s, 'ana')).toBe(signs.sheds('Dana'));
    const barrel = held(s, 'dana', 'barrel');
    expect(labels(s, 'dana', { on: 'card', card: barrel })).toEqual([buttons.giveUp]);
  });
});

describe('being shot at by nobody', () => {
  it('asks who flinches, and what it costs', () => {
    const s = brings('who-flinches', { ana: { hand: ['dodge'] } });
    expect(says(s, 'ana')).toBe(signs.flinch(null));
    expect(says(s, 'ben')).toBe(signs.flinch('Ana'));
    expect(labels(s, 'ana')).toEqual([buttons.flinch]);
  });

  it('says that every card in hand is a shot', () => {
    const s = under('full-hand', { hand: ['dodge', 'beer'] });
    expect(says(s, 'ana')).toBe(signs.shotPerCard(null));
    expect(says(s, 'ben')).toBe(signs.shotPerCard('Ana'));
    expect(labels(s, 'ana')).toEqual([buttons.takeTheHit]);
  });
});

describe('a shot at a card', () => {
  const s = under(
    'ricochet',
    { hand: ['shot'] },
    { ben: { table: ['barrel', 'scope'], hand: ['dodge'] } },
    'play',
  );
  const card = held(s, 'ana', 'shot');
  const barrel = held(s, 'ben', 'barrel');
  const choosing: Focus = { on: 'take', card, target: 'ben', take: null };

  it('is chosen beside a shot at the one it belongs to', () => {
    expect(says(s, 'ana', choosing)).toBe(signs.shootAtWhat('Ben'));
    expect(shows(s, 'ana', choosing)?.buttons).toEqual([
      {
        label: buttons.shootAt('Ben'),
        to: { send: { type: 'play', card, target: 'ben' } },
      },
    ]);
    expect(labels(s, 'ana', { ...choosing, take: barrel })).toEqual([
      buttons.shootAt('Barrel'),
      buttons.shootAt('Ben'),
    ]);
  });

  it('says what is shot at, and costs only that', () => {
    const shot = plays(s, 'ana', 'shot', { target: 'ben', take: barrel });
    expect(says(shot, 'ben')).toBe(signs.shotAtCard('Ana', null, 'Barrel'));
    expect(says(shot, 'ana')).toBe(signs.shotAtCard(null, 'Ben', 'Barrel'));
    expect(labels(shot, 'ben')).toEqual([buttons.barrel, buttons.loseCard('Barrel')]);
  });
});

describe('two shots at once', () => {
  it('are pointed out while one is held up', () => {
    const s = under('steady-aim', { hand: ['shot', 'shot'] }, {}, 'play');
    const [card = '', pay = ''] = see(s, 'ana').hand;
    expect(shows(s, 'ana', { on: 'card', card })?.hint).toBe(hints.both);
    expect(shows(s, 'ana', { on: 'card', card, pay })?.hint).toBe(hints.aim);
  });

  it('are all that is left once the shot of the turn is gone', () => {
    const s = plays(
      under('steady-aim', { hand: ['shot', 'shot', 'shot'] }, {}, 'play'),
      'ana',
      'shot',
      { target: 'ben' },
    );
    const [card = ''] = see(s, 'ana').hand;
    expect(says(s, 'ana', { on: 'card', card })).toBe(signs.secondShot);
    expect(shows(s, 'ana', { on: 'card', card })?.hint).toBe(hints.second);
  });
});

it('two shots at once can be fired with whatever counts as one', () => {
  const s = plays(
    under(
      'steady-aim',
      { character: 'swap', hand: ['shot', 'dodge', 'dodge'] },
      {},
      'play',
    ),
    'ana',
    'shot',
    { target: 'ben' },
  );
  const [card = ''] = see(s, 'ana').hand;
  expect(says(s, 'ana', { on: 'card', card })).toBe(signs.secondShot);
  expect(shows(s, 'ana', { on: 'card', card })?.hint).toBe(hints.second);
});

it('nobody is told to drink a beer that no one may drink', () => {
  const s = plays(
    under(
      'preacher',
      { hand: ['shot'] },
      { ben: { character: 'heal', lives: 1, hand: ['beer', 'beer'] } },
      'play',
    ),
    'ana',
    'shot',
    { target: 'ben' },
  );
  expect(says(does(s, 'ben', { type: 'give-in' }), 'ben')).toBe(signs.lastCards);
});

it('a card that has to be played is named', () => {
  const s = table(
    { ana: { character: 'heal' }, ben: {}, cy: {}, dana: {} },
    { event: 'frontier-law', at: 'begin', deck: ['beer', 'scope'] },
  );
  expect(says(s, 'ana')).toBe(signs.must('Scope'));
  expect(says(plays(s, 'ana', 'scope'), 'ana')).toBe(signs.turn(null));
});

it('a card an event stops says which event it is', () => {
  const s = under('preacher', { hand: ['beer'], lives: 2 }, {}, 'play');
  const card = held(s, 'ana', 'beer');
  expect(shows(s, 'ana', { on: 'card', card })?.hint).toBe(refusals.no_beer);
  expect(refusals.no_beer).toContain(events.preacher.name);
});

it('best of three says whether the card you choose stays or goes back, and does that', () => {
  const chosen = (s: ShootoutState) => {
    const card = see(s, 'ana').private[0] ?? '';
    const after = does(s, 'ana', { type: 'pick', card });
    return {
      label: labels(s, 'ana', { on: 'card', card }),
      kept: after.people.ana?.hand.includes(card),
    };
  };
  const usual = table({ ana: {}, ben: {}, cy: {}, dana: {} }, { at: 'begin' });
  expect(says(usual, 'ana')).toBe('Put one back on the deck');
  expect(chosen(usual)).toEqual({ label: ['Put it back'], kept: false });
  const thirst = under('thirst', { character: 'best-of-three' });
  expect(says(thirst, 'ana')).toBe('Keep one. The rest go back on the deck');
  expect(chosen(thirst)).toEqual({ label: ['Keep it'], kept: true });
  const mine = table(
    { ana: {}, ben: {}, cy: {}, dana: {} },
    { event: 'old-mine', at: 'begin', discard: ['beer', 'shot', 'dodge'] },
  );
  expect(says(mine, 'ana')).toBe(signs.putBack(null, 'discards'));
});

it('a card flipped for another turn', () => {
  const s = ends(
    table(
      { ana: { character: 'two-flips' }, ben: {}, cy: {}, dana: {} },
      { event: 'unfinished', at: 'begin', deck: ['duel', 'store', 'K♠', 'K♥'] },
    ),
  );
  expect(says(s, 'ana')).toBe(signs.flipped.again(null));
  expect(says(s, 'ben')).toBe(signs.flipped.again('Ana'));
});
