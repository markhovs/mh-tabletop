import { describe, expect, it } from 'vitest';
import { SHOW_TIME } from '../pace';
import { shootout } from '../rules';
import {
  answers,
  does,
  givesIn,
  held,
  plays,
  type TestSeat,
  table,
  uses,
  who,
} from '../testing';
import type { CardKind, ShootoutState } from '../types';
import { cameFrom, FLIGHT_TIME, LONGEST, newSince, opening, script } from './script';

const four = (ana: TestSeat, ben: TestSeat = {}, deck: string[] = []) =>
  table({ ana, ben, cy: {}, dana: {} }, { deck });
/** What is played out for `you` between two states. */
const seen = (before: ShootoutState, after: ShootoutState, you: string | null = 'cy') => {
  const last = shootout.viewFor(before, you).log.at(-1)?.id ?? 0;
  const view = shootout.viewFor(after, you);
  return script(newSince(view.log, last), view);
};
const acts = (...of: Parameters<typeof seen>) => seen(...of).map(({ act }) => act);

describe('what just happened, played out', () => {
  it('flies a shot to the discard pile, and fires it at its target', () => {
    const before = four({ hand: ['shot'] }, { hand: ['dodge'] });
    const after = plays(before, 'ana', 'shot', { target: 'ben' });
    const cues = seen(before, after);
    expect(cues.map(({ act }) => act)).toEqual([
      {
        do: 'fly',
        card: 'shot-0',
        from: { hand: 'ana' },
        to: 'discard',
        how: 'played',
      },
      { do: 'shoot', by: 'ana', at: 'ben', gun: null },
    ]);
    // The shot goes off as the card lands, not before.
    expect(cues[1]?.at).toBeGreaterThan(cues[0]?.at ?? 0);
  });

  it('lets a dodge dodge, and a hit hurt', () => {
    const shot = plays(four({ hand: ['shot'] }, { hand: ['dodge'] }), 'ana', 'shot', {
      target: 'ben',
    });
    const dodged = does(shot, 'ben', { type: 'answer', card: 'dodge-0' });
    expect(acts(shot, dodged)).toEqual([
      { do: 'fly', card: 'dodge-0', from: { hand: 'ben' }, to: 'discard' },
      { do: 'dodge', who: 'ben', by: 'ana', with: 'dodge' },
    ]);
    expect(acts(shot, givesIn(shot, 'ben'))).toEqual([
      { do: 'hit', who: 'ben', lives: 1 },
    ]);
  });

  it('lays cards where they go: in front of whoever played them, or of the prisoner', () => {
    const before = four({ hand: ['barrel', 'jail'] });
    const barrel = plays(before, 'ana', 'barrel');
    expect(acts(before, barrel)).toEqual([
      {
        do: 'fly',
        card: 'barrel-0',
        from: { hand: 'ana' },
        to: { table: 'ana' },
        how: 'laid',
      },
    ]);
    expect(acts(barrel, plays(barrel, 'ana', 'jail', { target: 'ben' }))).toEqual([
      {
        do: 'fly',
        card: 'jail-0',
        from: { hand: 'ana' },
        to: { table: 'ben' },
        how: 'laid',
      },
      { do: 'bars', who: 'ben', how: 'shut' },
    ]);
  });

  it('shoots with whatever weapon lies in front of them', () => {
    const before = four({ hand: ['shot'], table: ['barrel', 'range3'] });
    const after = plays(before, 'ana', 'shot', { target: 'ben' });
    expect(acts(before, after)).toContainEqual({
      do: 'shoot',
      by: 'ana',
      at: 'ben',
      gun: 'range3',
    });
  });

  it('plays out a duel: the call, then every shot at the other one', () => {
    const before = four({ hand: ['duel', 'shot'] }, { hand: ['shot', 'beer'] });
    const called = plays(before, 'ana', 'duel', { target: 'ben' });
    expect(acts(before, called)).toEqual([
      {
        do: 'fly',
        card: 'duel-0',
        from: { hand: 'ana' },
        to: 'discard',
        how: 'played',
      },
      { do: 'duel', by: 'ana', at: 'ben' },
    ]);
    expect(acts(called, answers(called, 'ben', 'shot'))).toContainEqual({
      do: 'shoot',
      by: 'ben',
      at: 'ana',
      gun: null,
    });
  });

  it('fires an answer to an ambush into the room', () => {
    const before = four({ hand: ['ambush'] }, { hand: ['shot'] });
    const ambushed = plays(before, 'ana', 'ambush');
    expect(acts(ambushed, answers(ambushed, 'ben', 'shot'))).toContainEqual({
      do: 'shoot',
      by: 'ben',
      at: null,
      gun: null,
    });
  });

  it('lights the dynamite wherever it lands', () => {
    const before = four({ hand: ['dynamite'] });
    const lit = plays(before, 'ana', 'dynamite');
    expect(acts(before, lit)).toEqual([
      {
        do: 'fly',
        card: 'dynamite-0',
        from: { hand: 'ana' },
        to: { table: 'ana' },
        how: 'laid',
      },
      { do: 'fuse', who: 'ana', card: 'dynamite-0' },
    ]);
    const held = table(
      { ana: { table: ['dynamite'] }, ben: {}, cy: {}, dana: {} },
      { at: 'begin', deck: ['5♥'] },
    );
    const passed = script(held.log, shootout.viewFor(held, 'cy')).map(({ act }) => act);
    expect(passed).toContainEqual({ do: 'fuse', who: 'ben', card: 'dynamite-0' });
    expect(passed).toContainEqual({
      do: 'fly',
      card: 'dynamite-0',
      from: { table: 'ana' },
      to: { table: 'ben' },
    });
  });

  it.each([
    ['5♥', 'open'],
    ['5♠', 'held'],
  ])('turns the key when %s is flipped: the bars are %s', (flipped, how) => {
    const s = table(
      { ana: {}, ben: { table: ['jail'] }, cy: {}, dana: {} },
      { turn: 'ben', at: 'begin', deck: [flipped] },
    );
    const played = script(s.log, shootout.viewFor(s, 'cy')).map(({ act }) => act);
    expect(played).toContainEqual({ do: 'bars', who: 'ben', how });
  });

  it.each([
    ['jail', '5♥', 'bars'],
    ['jail', '5♠', 'bars'],
    ['dynamite', '5♠', 'blast'],
  ] as const)(
    'puts away the %s only after the %s that was flipped',
    (kind, flipped, then) => {
      const s = table(
        { ana: {}, ben: { table: [kind] }, cy: {}, dana: {} },
        { turn: 'ben', at: 'begin', deck: [flipped] },
      );
      const cues = script(s.log, shootout.viewFor(s, 'cy'));
      const start = cues.findIndex(({ act }) => act.do === 'show');
      const [show, what, away] = cues.slice(start);
      expect(show?.act).toMatchObject({ do: 'show', to: 'discard' });
      expect(what?.act.do).toBe(then);
      expect(away?.act).toEqual({
        do: 'fly',
        card: `${kind}-0`,
        from: { table: 'ben' },
        to: 'discard',
      });
      expect((what?.at ?? 0) - (show?.at ?? 0)).toBeGreaterThanOrEqual(SHOW_TIME);
    },
  );

  it('gives each of several flipped cards its whole time', () => {
    const s = table(
      { ana: {}, ben: { table: ['dynamite', 'jail'] }, cy: {}, dana: {} },
      { turn: 'ben', at: 'begin', deck: ['5♦', '5♥'] },
    );
    const cues = script(s.log, shootout.viewFor(s, 'cy'));
    const [first, second] = cues.filter(({ act }) => act.do === 'show');
    const opens = cues.find(({ act }) => act.do === 'bars');
    expect((second?.at ?? 0) - (first?.at ?? 0)).toBeGreaterThanOrEqual(SHOW_TIME);
    expect((opens?.at ?? 0) - (second?.at ?? 0)).toBeGreaterThanOrEqual(SHOW_TIME);
  });

  it('shows cards nobody may know face down, and leaves your own to your hand', () => {
    const before = four({ hand: ['stagecoach'] });
    const after = plays(before, 'ana', 'stagecoach');
    const back = { do: 'fly', card: null, from: 'deck', to: { hand: 'ana' } };
    expect(acts(before, after).slice(1)).toEqual([back, back]);
    expect(acts(before, after, 'ana')).toHaveLength(1);
  });

  it('holds up a flipped card before it is discarded', () => {
    const shot = plays(
      four({ hand: ['shot'] }, { table: ['barrel'] }, ['5♥']),
      'ana',
      'shot',
      {
        target: 'ben',
      },
    );
    const cues = seen(shot, does(shot, 'ben', { type: 'barrel' }));
    expect(cues.map(({ act }) => act)).toEqual([
      { do: 'show', card: 'saloon-0', to: 'discard' },
      { do: 'dodge', who: 'ben', by: 'ana', with: 'barrel' },
    ]);
    // Long enough to read it.
    expect((cues[1]?.at ?? 0) - (cues[0]?.at ?? 0)).toBeGreaterThan(1500);
  });

  it('never takes longer than a moment, however much happens', () => {
    const before = table(
      {
        ana: { hand: ['gatling'] },
        ben: {},
        cy: {},
        dana: { lives: 1, hand: [], table: ['barrel', 'scope', 'mustang'] },
        eve: {},
        finn: {},
        gus: {},
      },
      {},
    );
    let after = plays(before, 'ana', 'gatling');
    while (after.steps.at(-1)?.t === 'dodge') {
      after = givesIn(after, after.steps.at(-1)?.player ?? '');
    }
    const cues = seen(before, after, null);
    expect(cues.length).toBeGreaterThan(8);
    expect(Math.max(...cues.map(({ at }) => at))).toBeLessThanOrEqual(LONGEST);
    const times = cues.map(({ at }) => at);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
  });

  it('plays nothing for someone who was away while a lot happened', () => {
    const entries = Array.from({ length: 30 }, (_, id) => ({
      id,
      what: 'loses' as const,
      player: 'ana',
    }));
    const view = shootout.viewFor(four({}), 'ben');
    expect(script(entries, view)).toEqual([]);
    // Nor for someone who has just sat down.
    expect(newSince(entries, null)).toEqual([]);
  });
});

describe('the opening', () => {
  const start = shootout.create(['ana', 'ben', 'cy', 'dana'], 'opening', {});
  const sheriff = start.turn.player;

  it('nails up the posters, pins on the star, and tells you who you are', () => {
    const cues = opening(shootout.viewFor(start, 'cy'));
    expect(cues.map(({ act }) => act)).toEqual([
      ...start.players.map((id) => ({ do: 'nail', who: id })),
      { do: 'star', who: sheriff },
      { do: 'role', who: 'cy', role: start.people.cy?.role, three: false },
    ]);
    const times = cues.map(({ at }) => at);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
  });

  it('pins on no star for three, who play without a sheriff', () => {
    const three = shootout.create(['ana', 'ben', 'cy'], 'opening', { cowtown: true });
    const acts = opening(shootout.viewFor(three, 'ben')).map(({ act }) => act);
    expect(acts.map(({ do: what }) => what)).toEqual(['nail', 'nail', 'nail', 'role']);
    expect(acts.at(-1)).toMatchObject({ do: 'role', three: true });
  });

  it('keeps every other role to itself', () => {
    const told = opening(shootout.viewFor(start, null)).map(({ act }) => act.do);
    expect(told).not.toContain('role');
  });

  it('is over once someone has played, however little', () => {
    let s = does(start, sheriff, { type: 'end' });
    const [card] = who(s, sheriff).hand;
    if (card === undefined) throw new Error('the sheriff holds more than they may keep');
    s = does(s, sheriff, { type: 'discard', cards: [card] });
    expect(opening(shootout.viewFor(s, 'cy'))).toEqual([]);
    expect(opening(shootout.viewFor(four({}), 'cy'))).toEqual([]);
  });
});

describe('where your new cards come from', () => {
  it('is the deck, or the person they were taken from', () => {
    const before = four(
      { hand: ['steal', 'steal'] },
      { hand: ['beer'], table: ['scope'] },
    );
    const one = plays(before, 'ana', 'steal', { target: 'ben', take: 'scope-0' });
    const two = plays(one, 'ana', 'steal', { target: 'ben', take: 'hand' });
    const view = shootout.viewFor(two, 'ana');
    const entries = newSince(
      view.log,
      shootout.viewFor(before, 'ana').log.at(-1)?.id ?? 0,
    );
    expect(cameFrom(['scope-0', 'beer-0'], entries, 'ana')).toEqual({
      'scope-0': { table: 'ben' },
      'beer-0': { hand: 'ben' },
    });
    expect(cameFrom(['shot-4'], [], 'ana')).toEqual({ 'shot-4': 'deck' });
  });
});

describe('Cowtown’s cards and abilities', () => {
  const acts = (s: ShootoutState, from: number, viewer = 'cy') =>
    script(newSince(s.log, from), shootout.viewFor(s, viewer)).map(({ act }) => act.do);

  it('stamps a borrowed ability on its borrower, and drops a life given up', () => {
    const mae = table(
      { ana: { character: 'borrow' }, ben: { character: 'heal' }, cy: {}, dana: {} },
      { at: 'begin' },
    );
    const lent = does(mae, 'ana', { type: 'borrow', character: 'heal' });
    expect(acts(lent, mae.logged)[0]).toBe('borrow');
    const bo = four({ character: 'life-for-cards' });
    expect(acts(does(bo, 'ana', { type: 'ability' }), bo.logged)[0]).toBe('spend');
  });

  it('sees no bullet go by when a punch is dodged', () => {
    const dodges = (card: 'punch' | 'knife') => {
      const laid = card === 'knife' ? { table: [card] } : { hand: [card] };
      const s = four(laid, { hand: ['dodge'] });
      const at =
        card === 'knife'
          ? uses(s, 'ana', card, { target: 'ben' })
          : plays(s, 'ana', card, { target: 'ben' });
      const over = answers(at, 'ben', 'dodge');
      return script(newSince(over.log, at.logged), shootout.viewFor(over, 'cy')).at(-1)
        ?.act;
    };
    expect(dodges('punch')).toEqual({
      do: 'dodge',
      who: 'ben',
      by: 'ana',
      with: 'dodge',
      bare: true,
    });
    expect(dodges('knife')).toEqual({
      do: 'dodge',
      who: 'ben',
      by: 'ana',
      with: 'dodge',
    });
  });

  it('hands a card over from whoever gives it', () => {
    const entries = [{ id: 1, what: 'gives', player: 'ben', target: 'ana' }] as const;
    expect(cameFrom(['shot-4'], entries, 'ana')).toEqual({ 'shot-4': { hand: 'ben' } });
  });

  it('fire for the cards that shoot, and not for those aimed at someone otherwise', () => {
    const s = four(
      { hand: ['honky-tonk', 'beer', 'tequila', 'stagecoach'] },
      { hand: ['beer'] },
    );
    const took = plays(s, 'ana', 'honky-tonk', {
      target: 'ben',
      take: 'hand',
      pay: 'beer',
    });
    expect(acts(took, s.logged)).not.toContain('shoot');
    const healed = plays(took, 'ana', 'tequila', { target: 'ben', pay: 'stagecoach' });
    expect(acts(healed, took.logged)).not.toContain('shoot');
  });

  it('fire for a card used from the table', () => {
    const s = four({ table: ['knife'] }, { hand: ['beer'] });
    const used = uses(s, 'ana', 'knife', { target: 'ben' });
    expect(acts(used, s.logged)).toEqual(['fly', 'shoot']);
  });

  it('show a card that cancels a shot leaving the table, not the hand', () => {
    const s = plays(four({ hand: ['shot'] }, { table: ['iron-plate'] }), 'ana', 'shot', {
      target: 'ben',
    });
    const used = does(s, 'ben', { type: 'use', card: held(s, 'ben', 'iron-plate') });
    const flights = script(
      newSince(used.log, s.logged),
      shootout.viewFor(used, 'cy'),
    ).flatMap(({ act }) => (act.do === 'fly' ? [act.from] : []));
    expect(flights).toEqual([{ table: 'ben' }]);
    expect(
      script(newSince(used.log, s.logged), shootout.viewFor(used, 'cy')),
    ).toContainEqual({
      at: 200,
      act: { do: 'dodge', who: 'ben', by: 'ana', with: 'iron-plate' },
    });
  });

  it('knows a card thrown from the hand from one that lay on the table', () => {
    const duck = (card: CardKind) => {
      const s = plays(
        four({ hand: ['shot'] }, { character: 'any-dodge', hand: [card] }),
        'ana',
        'shot',
        { target: 'ben' },
      );
      const after = answers(s, 'ben', card);
      return script(newSince(after.log, s.logged), shootout.viewFor(after, 'cy')).map(
        ({ act }) => act,
      );
    };
    // Any card will do for them, and none of these stops the bullet itself.
    for (const card of ['barrel', 'bible', 'iron-plate'] as const) {
      expect(duck(card)).toMatchObject([
        { do: 'fly', from: { hand: 'ben' }, to: 'discard' },
        { do: 'dodge', who: 'ben', with: 'dodge' },
      ]);
    }
    expect(duck('sidestep')[1]).toMatchObject({ do: 'dodge', with: 'sidestep' });
  });

  it('tells a card laid from one used later', () => {
    const how = (s: ShootoutState, from: number) =>
      script(newSince(s.log, from), shootout.viewFor(s, 'cy')).flatMap(({ act }) =>
        act.do === 'fly' && act.how !== undefined ? [act.how] : [],
      );
    const before = four({ hand: ['canteen'], lives: 2 });
    expect(how(plays(before, 'ana', 'canteen'), before.logged)).toEqual(['laid']);
    const later = four({ table: ['canteen'], lives: 2 });
    expect(how(uses(later, 'ana', 'canteen'), later.logged)).toEqual(['played']);
  });

  it('hears a beer that is an answer as one that is played', () => {
    const entries = [{ id: 1, what: 'answers', player: 'ben', card: 'beer-0' }] as const;
    expect(script(entries, shootout.viewFor(four({}), 'cy'))[0]?.act).toMatchObject({
      do: 'fly',
      how: 'played',
    });
  });

  it('counts the shots of one crank of the gatling', () => {
    const s = four({ hand: ['gatling'] });
    const after = plays(s, 'ana', 'gatling');
    expect(
      script(newSince(after.log, s.logged), shootout.viewFor(after, 'cy')).flatMap(
        ({ act }) => (act.do === 'shoot' ? [act.round] : []),
      ),
    ).toEqual([0, 1, 2]);
  });

  it('strikes the match as the dynamite lands, before its fuse burns', () => {
    const s = four({ hand: ['dynamite'] });
    const lit = plays(s, 'ana', 'dynamite');
    const cues = script(newSince(lit.log, s.logged), shootout.viewFor(lit, 'cy'));
    const [lands, burns] = ['fly', 'fuse'].map((what) =>
      cues.find(({ act }) => act.do === what),
    );
    expect((burns?.at ?? 0) - (lands?.at ?? 0)).toBeGreaterThan(FLIGHT_TIME);
  });

  it('show a card handed out going to whoever gets it', () => {
    const s = table(
      { ana: { character: 'share-draw' }, ben: {}, cy: {}, dana: {} },
      { at: 'begin' },
    );
    const step = s.steps.at(-1);
    const card = step?.t === 'give' ? (step.cards[0] ?? '') : '';
    const given = does(s, 'ana', { type: 'pick', card });
    expect(acts(given, s.logged)).toEqual(['fly']);
  });
});
