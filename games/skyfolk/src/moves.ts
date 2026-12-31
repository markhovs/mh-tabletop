import type { ApplyResult, PlayerId } from '@mh-tabletop/platform';

import { COST, HAND_LIMIT, NOBODY, PAIRED, partnerOf } from './content';
import {
  ALL_GOODS,
  fitsRates,
  gains,
  gives,
  has,
  isTrade,
  none,
  only,
  plus,
  reversed,
  sameTrade,
  total,
} from './goods';
import {
  canRaid,
  firstCorners,
  fleetsAt,
  freeEdgesAt,
  goldenAt,
  harbourPlaces,
  isSky,
  moorings,
  movable,
  neighbours,
  piecesLeft,
  placesFor,
  placesToSail,
  ratesOf,
} from './island';
import { hexOf } from './land';
import { canAttack, nextToArm } from './lines';
import { isLived, landOf, planOf } from './maps';
import { lengthOfAll, stepKey } from './pace';
import { attackRoost, prowl } from './raids';
import {
  askFinder,
  askForFirst,
  askForGolden,
  askToMoor,
  bringGoods,
  chance,
  draft,
  explore,
  findCircle,
  findRoute,
  findWinner,
  flyKites,
  giveKites,
  handOf,
  latest,
  layIsland,
  meetVillages,
  nextAfter,
  pointsOf,
  randomGood,
  reach,
  silence,
  startTurn,
  supplyOf,
  take,
  tell,
  throwDice,
} from './state';
import type {
  Action,
  Good,
  Goods,
  Piece,
  SkyfolkIntent,
  SkyfolkState,
  Step,
  Trade,
  Wonder,
} from './types';
import { claimable, STEP_COST, STEPS, wonderOf } from './wonders';

/** Why something can't be done, said to whoever tried. */
class Refused extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function need(ok: boolean, code: string, message: string): asserts ok {
  if (!ok) throw new Refused(code, message);
}

type Of<T extends SkyfolkIntent['type']> = Extract<SkyfolkIntent, { type: T }>;

/** Back to where the turn was before the storm or the free bridges. */
const carryOn = (s: SkyfolkState): void => {
  s.step = { kind: s.rolled ? 'act' : 'roll' };
};

/** Changes what someone holds; the supply has the rest. */
const change = (s: SkyfolkState, p: PlayerId, by: Goods): void => {
  s.hands[p] = plus(handOf(s, p), by);
};

/** Their hand changed, so their offer is off; what others proposed still stands. */
function newHand(s: SkyfolkState): void {
  s.talk = {
    offer: null,
    answers: Object.fromEntries(
      Object.entries(s.talk.answers).filter(([, answer]) => answer.kind === 'trade'),
    ),
  };
}

/** How many homes everyone begins with. */
const roundsOf = ({ board: { map } }: SkyfolkState): number =>
  planOf(map)?.third ? 3 : 2;

/** Draws the next harbour to place; the first cottages come after the last one. */
function nextHarbour(s: SkyfolkState, first: PlayerId): void {
  const harbours = [...(s.hidden?.harbours ?? [])];
  const good = harbours.pop();
  if (s.hidden === undefined || good === undefined || harbourPlaces(s).length === 0) {
    s.turn = first;
    s.step = { kind: 'cottage', placed: 0 };
    return;
  }
  s.hidden = { ...s.hidden, harbours };
  s.step = { kind: 'harbour', good, left: harbours.length, first };
}

/** Someone places a harbour they found, and goes on to the next, or with their turn. */
function moor(s: SkyfolkState, p: PlayerId, { at, good }: Of<'place'>): void {
  if (s.step.kind !== 'moor') return;
  const kept = s.kept?.[p] ?? [];
  const which = good === undefined ? 0 : kept.indexOf(good);
  const trades = kept[which];
  need(trades !== undefined, 'not_yours', 'You have no such harbour.');
  need(moorings(s, p).includes(at), 'taken', 'No harbour can lie there.');
  s.kept = { ...s.kept, [p]: kept.filter((_, i) => i !== which) };
  s.board = {
    ...s.board,
    harbours: [...s.board.harbours, { edge: at, good: trades }],
  };
  tell(s, { type: 'harbour', by: p, at, good: trades });
  s.step = s.step.next;
  askToMoor(s, p);
}

function place(s: SkyfolkState, p: PlayerId, intent: Of<'place'>): void {
  const { at, airship = false } = intent;
  if (s.step.kind === 'moor') {
    moor(s, p, intent);
    return;
  }
  if (s.step.kind === 'harbour') {
    const { good, first } = s.step;
    need(harbourPlaces(s).includes(at), 'taken', 'No harbour can lie there.');
    s.board = { ...s.board, harbours: [...s.board.harbours, { edge: at, good }] };
    tell(s, { type: 'harbour', by: p, at, good });
    s.turn = nextAfter(s, p);
    nextHarbour(s, first);
    return;
  }
  if (s.step.kind === 'cottage') {
    need(firstCorners(s).includes(at), 'taken', 'Your first homes can’t stand there.');
    s.homes[at] = { by: p, windmill: false };
    tell(s, { type: 'placed', by: p, what: 'cottage', at });
    reach(s, p, at, true);
    const last = s.step.placed >= (roundsOf(s) - 1) * s.players.length;
    if (last) bringGoods(s, p, at);
    s.step = { kind: 'bridge', placed: s.step.placed, from: at };
    if (last) askFinder(s, p, goldenAt(s, at));
    return;
  }
  need(s.step.kind === 'bridge', 'not_now', 'Nothing is placed for free now.');
  need(
    freeEdgesAt(s, s.step.from, p, airship ? 'airship' : 'bridge').includes(at),
    'not_beside',
    'It starts at the cottage you just placed.',
  );
  if (airship) s.airships = { ...s.airships, [at]: p };
  else s.bridges[at] = p;
  tell(s, { type: 'placed', by: p, what: airship ? 'airship' : 'bridge', at });
  meetVillages(s, p);
  const golden = explore(s, p, at);
  const placed = s.step.placed + 1;
  const count = s.players.length;
  const rounds = roundsOf(s);
  if (placed === rounds * count) {
    // Whoever placed first begins: the last to place, or after three rounds the next.
    startTurn(s, rounds % 2 === 0 ? p : nextAfter(s, p));
  } else {
    // Once round, then back again from the last, and round again where there are three.
    if (placed % count !== 0)
      s.turn = nextAfter(s, p, Math.floor(placed / count) % 2 === 0 ? 1 : count - 1);
    s.step = { kind: 'cottage', placed };
  }
  askFinder(s, p, golden);
}

/** How many goods everyone may choose for this number. */
function goldenFor(s: SkyfolkState, number: number): Record<PlayerId, number> {
  const owes: Record<PlayerId, number> = {};
  const most = total(supplyOf(s));
  s.board.gardens.forEach((garden, hex) => {
    if (garden.number !== number || garden.kind !== 'golden' || hex === s.storm) return;
    for (const corner of hexOf(landOf(s.board), hex).corners) {
      const home = s.homes[corner];
      if (home !== undefined && home.by !== NOBODY && most > 0)
        owes[home.by] = Math.min(most, (owes[home.by] ?? 0) + (home.windmill ? 2 : 1));
    }
  });
  return owes;
}

/**
 * Everything a roll brings, as far as the supply goes, with what everyone chose at
 * the golden gardens.
 */
function harvest(
  s: SkyfolkState,
  number: number,
  chosen: Record<PlayerId, Goods> = {},
): void {
  const land = landOf(s.board);
  const due: Record<PlayerId, Goods> = Object.fromEntries(
    Object.entries(chosen).map(([p, goods]) => [p, plus(none(), goods)]),
  );
  s.board.gardens.forEach((garden, hex) => {
    if (garden.number !== number || garden.good === null || hex === s.storm) return;
    for (const corner of hexOf(land, hex).corners) {
      const home = s.homes[corner];
      if (home === undefined || home.by === NOBODY) continue;
      const goods = only(garden.good, home.windmill ? 2 : 1);
      due[home.by] = plus(due[home.by] ?? none(), goods);
    }
  });
  const supply = supplyOf(s);
  const short: Good[] = [];
  for (const good of ALL_GOODS) {
    const to = Object.values(due).filter((goods) => goods[good] > 0);
    const left = supply[good];
    if (to.reduce((sum, goods) => sum + goods[good], 0) <= left) continue;
    // Too few for everyone: nobody gets any, but one alone gets what is left.
    short.push(good);
    for (const goods of to) goods[good] = to.length === 1 ? left : 0;
  }
  const got = Object.fromEntries(Object.entries(due).filter(([, g]) => total(g) > 0));
  for (const [p, goods] of Object.entries(got)) change(s, p, goods);
  tell(s, { type: 'harvest', got, short });
  flyKites(s, number);
}

/** Someone throws for the first turn; the last of a round settles it, or those who tie go on. */
function throwForFirst(
  s: SkyfolkState,
  p: PlayerId,
  step: Extract<Step, { kind: 'first' }>,
): void {
  const { among, round } = step;
  need(
    among.includes(p) && step.thrown[p] === undefined,
    'not_now',
    'Wait for the others.',
  );
  const dice = throwDice(s);
  const thrown = { ...step.thrown, [p]: dice };
  tell(s, { type: 'threw', by: p, dice });
  s.step = { ...step, thrown };
  if (among.some((q) => thrown[q] === undefined)) return;
  const sum = (q: PlayerId) => (thrown[q]?.[0] ?? 0) + (thrown[q]?.[1] ?? 0);
  const highest = Math.max(...among.map(sum));
  const left = among.filter((q) => sum(q) === highest);
  const [by = p] = left;
  if (left.length > 1) {
    tell(s, { type: 'tied', who: left });
    askForFirst(s, left, round + 1);
    return;
  }
  tell(s, { type: 'first', by, sum: highest });
  s.turn = by;
  // On the first flight everyone has their homes already.
  if (s.board.map === undefined && Object.keys(s.homes).length > 0) startTurn(s, by);
  else nextHarbour(s, by);
}

function roll(s: SkyfolkState, p: PlayerId): void {
  need(s.step.kind === 'roll', 'not_now', 'The dice are thrown already.');
  const dice = throwDice(s);
  s.rolled = true;
  tell(s, { type: 'rolled', by: p, dice });
  const owes = prowl(s, dice);
  if (Object.keys(owes).length === 0) settle(s, dice);
  else s.step = { kind: 'golden', owes, number: null, next: null, dice };
}

/** Whoever holds too much has given it back: what else a 7 brings. */
function afterSeven(s: SkyfolkState): void {
  if (planOf(s.board.map)?.raids === undefined) {
    s.step = { kind: 'storm' };
    return;
  }
  robOneOf(
    s,
    s.turn,
    s.players.filter((q) => total(handOf(s, q)) > 0),
  );
}

/** What a roll brings, once the raiders are gone. */
function settle(s: SkyfolkState, dice: readonly [number, number]): void {
  const number = dice[0] + dice[1];
  if (number !== 7) {
    const owes = goldenFor(s, number);
    if (Object.keys(owes).length > 0) askForGolden(s, owes, number, null);
    else {
      harvest(s, number);
      s.step = { kind: 'act' };
    }
    return;
  }
  const owes = Object.fromEntries(
    s.players.flatMap((q) => {
      const held = total(handOf(s, q));
      return held > HAND_LIMIT ? [[q, Math.floor(held / 2)]] : [];
    }),
  );
  if (Object.keys(owes).length > 0) s.step = { kind: 'discard', owes };
  else afterSeven(s);
}

/** Someone chooses at the golden gardens; the last of them brings everything. */
function pick(s: SkyfolkState, p: PlayerId, goods: Goods): void {
  need(s.step.kind === 'golden', 'not_now', 'There is nothing to choose now.');
  const { owes, number, next, dice } = s.step;
  need(
    owes[p] !== undefined && s.picks?.[p] === undefined,
    'not_now',
    'Wait for the others.',
  );
  need(total(goods) === owes[p], 'wrong_number', `Choose exactly ${owes[p]}.`);
  need(has(supplyOf(s), goods), 'no_supply', 'The supply doesn’t have that.');
  if (dice !== undefined) {
    const { [p]: _, ...others } = owes;
    change(s, p, goods);
    tell(s, { type: 'goods', to: p, goods, spoils: true });
    const goesOn = Object.keys(others).length > 0 && total(supplyOf(s)) > 0;
    if (goesOn) s.step = { ...s.step, owes: others };
    else settle(s, dice);
    return;
  }
  const picks = { ...s.picks, [p]: goods };
  s.picks = picks;
  if (Object.keys(owes).some((q) => picks[q] === undefined)) return;
  s.picks = {};
  s.step = next ?? { kind: 'act' };
  if (number !== null) {
    harvest(s, number, picks);
    return;
  }
  change(s, p, goods);
  tell(s, { type: 'goods', to: p, goods, found: true });
}

function giveBack(s: SkyfolkState, p: PlayerId, goods: Goods): void {
  need(s.step.kind === 'discard', 'not_now', 'Nothing has to be returned now.');
  const { [p]: owed, ...owes } = s.step.owes;
  need(owed !== undefined, 'not_now', 'You have nothing to return.');
  need(total(goods) === owed, 'wrong_number', `Return exactly ${owed}.`);
  need(has(handOf(s, p), goods), 'not_yours', 'You don’t have those goods.');
  change(s, p, reversed(goods));
  tell(s, { type: 'returned', by: p, goods });
  if (Object.keys(owes).length > 0) s.step = { kind: 'discard', owes };
  else afterSeven(s);
}

function steal(s: SkyfolkState, by: PlayerId, from: PlayerId, kite = false): void {
  if (kite) {
    carryOn(s);
    giveKites(s, from, -1);
    giveKites(s, by, 1);
    tell(s, { type: 'stolen', by, from, good: null, kite });
    return;
  }
  const good = randomGood(chance(s, 'steal'), handOf(s, from));
  carryOn(s);
  if (good === null) return;
  change(s, from, only(good, -1));
  change(s, by, only(good));
  tell(s, { type: 'stolen', by, from, good });
}

function moveStorm(s: SkyfolkState, p: PlayerId, to: number): void {
  need(s.step.kind === 'storm', 'not_now', 'The storm stays where it is for now.');
  need(
    to < s.board.gardens.length && isLived(s.board, to),
    'nowhere',
    'There is no such garden.',
  );
  need(to !== s.storm, 'same_place', 'The storm has to move on.');
  s.storm = to;
  tell(s, { type: 'storm', by: p, to });
  robOneOf(s, p, neighbours(s, to));
}

/** The raider can go instead of the storm, to open sky or away from everything. */
function moveRaider(s: SkyfolkState, p: PlayerId, to: number | null): void {
  need(s.step.kind === 'storm', 'not_now', 'The raider stays where it is for now.');
  need(s.board.map !== undefined, 'nowhere', 'There is no raider here.');
  need(canRaid(s, p), 'no_village', 'First fly to a village: then you can send it.');
  need(to === null || isSky(s.board, to), 'nowhere', 'The raider needs open sky.');
  need(to !== (s.raider ?? null), 'same_place', 'The raider has to move on.');
  s.raider = to;
  tell(s, { type: 'raider', by: p, to });
  robOneOf(s, p, to === null ? [] : fleetsAt(s, to), true);
}

/**
 * They take a good from someone there, and choose from whom when there are several. The
 * raider can take a kite instead.
 */
function robOneOf(s: SkyfolkState, p: PlayerId, there: PlayerId[], raider = false): void {
  const others = there.filter((q) => q !== p);
  const kites = raider ? others.filter((q) => (s.kites?.[q] ?? 0) > 0) : [];
  const [first] = others;
  if (first === undefined) carryOn(s);
  else if (others.length === 1 && kites.length === 0) steal(s, p, first);
  else if (others.length === 1 && total(handOf(s, first)) === 0) steal(s, p, first, true);
  else s.step = { kind: 'steal', from: others, ...(kites.length > 0 ? { kites } : {}) };
}

function build(s: SkyfolkState, p: PlayerId, what: Piece, at: number): void {
  const free = s.step.kind === 'bridges';
  need(free || s.step.kind === 'act', 'not_now', 'Roll the dice first.');
  const links = what === 'bridge' || what === 'airship';
  need(!free || links, 'not_now', 'Build what is free first.');
  need(free || has(handOf(s, p), COST[what]), 'too_poor', 'You can’t pay for that yet.');
  need(piecesLeft(s, p, what) > 0, 'no_pieces', 'You have none of those left.');
  need(placesFor(s, p, what).includes(at), 'no_place', 'That can’t be built there.');
  if (what === 'bridge') s.bridges[at] = p;
  else if (what === 'airship') {
    s.airships = { ...s.airships, [at]: p };
    s.fleet = { built: [...(s.fleet?.built ?? []), at], moved: s.fleet?.moved ?? false };
  } else s.homes[at] = { by: p, windmill: what === 'windmill' };
  tell(s, { type: 'built', by: p, what, at, free });
  if (what === 'cottage') reach(s, p, at);
  findRoute(s);
  if (!free) {
    change(s, p, reversed(COST[what]));
    newHand(s);
  }
  const golden = links ? explore(s, p, at) : 0;
  if (s.step.kind === 'bridges') {
    const left = s.step.left - 1;
    if (left > 0 && canLink(s, p)) s.step = { kind: 'bridges', left };
    else carryOn(s);
  }
  if (what === 'airship') take(s, p, at);
  // A new home may join a line to a village, or have a coast for a harbour.
  meetVillages(s, p);
  if (what === 'cottage') askToMoor(s, p);
  askFinder(s, p, golden);
}

/** Whether there is a place for another bridge or airship of theirs. */
const canLink = (s: SkyfolkState, p: PlayerId): boolean =>
  placesFor(s, p, 'bridge').length > 0 || placesFor(s, p, 'airship').length > 0;

/** One airship a turn may fly somewhere else. */
function sail(s: SkyfolkState, p: PlayerId, from: number, to: number): void {
  const { built = [], moved = false } = s.fleet ?? {};
  need(!moved, 'moved', 'One airship can move each turn.');
  need(movable(s, p, built).includes(from), 'fixed', 'That airship has to stay.');
  need(placesToSail(s, p, from).includes(to), 'no_place', 'It can’t fly there.');
  const { [from]: _, ...others } = s.airships ?? {};
  s.airships = { ...others, [to]: p };
  s.fleet = { built, moved: true };
  if (s.stormships?.includes(from))
    s.stormships = s.stormships.map((edge) => (edge === from ? to : edge));
  tell(s, { type: 'sailed', by: p, from, to });
  findRoute(s);
  take(s, p, to);
  meetVillages(s, p);
  askFinder(s, p, explore(s, p, to));
}

function buy(s: SkyfolkState, p: PlayerId): void {
  need(s.step.kind === 'act', 'not_now', 'Roll the dice first.');
  need(has(handOf(s, p), COST.card), 'too_poor', 'You can’t pay for that yet.');
  const kind = s.deck.pop();
  need(kind !== undefined, 'no_cards', 'There are no cards left.');
  change(s, p, reversed(COST.card));
  s.cards[p] = [...(s.cards[p] ?? []), { kind, turn: s.turns }];
  tell(s, { type: 'bought', by: p });
  newHand(s);
}

/** Someone throws themselves at the roost at the end of their line, and their turn is over. */
function attack(s: SkyfolkState, p: PlayerId): void {
  need(canAttack(s, p), 'too_far', 'Your line has to reach your lost home first.');
  attackRoost(s, p);
  // The home may be the one they needed to win.
  findWinner(s);
  if (s.step.kind !== 'over') end(s, p);
}

function claim(s: SkyfolkState, p: PlayerId, wonder: Wonder): void {
  need(wonderOf(s, p) === null, 'one_wonder', 'You have a wonder already.');
  need(s.wonders?.[wonder]?.by === null, 'taken', 'That wonder is not free.');
  need(
    claimable(s, p, pointsOf(s, p)).includes(wonder),
    'not_ready',
    'You don’t have what that wonder needs yet.',
  );
  s.wonders = { ...s.wonders, [wonder]: { by: p, level: 0 } };
  tell(s, { type: 'claimed', by: p, wonder });
}

/** The next step of their wonder. */
function raise(s: SkyfolkState, p: PlayerId): void {
  const wonder = wonderOf(s, p);
  const level = wonder === null ? 0 : (s.wonders?.[wonder]?.level ?? 0) + 1;
  need(wonder !== null, 'no_wonder', 'First choose a wonder.');
  need(level <= STEPS, 'finished', 'Your wonder is finished.');
  need(has(handOf(s, p), STEP_COST[wonder]), 'too_poor', 'You can’t pay for that yet.');
  change(s, p, reversed(STEP_COST[wonder]));
  s.wonders = { ...s.wonders, [wonder]: { by: p, level } };
  tell(s, { type: 'raised', by: p, wonder, level });
  newHand(s);
}

/** Why a card can't be played now, or `null` when it can. */
export function whyNot(s: SkyfolkState, p: PlayerId, card: Action): string | null {
  if (s.step.kind !== 'act' && s.step.kind !== 'roll')
    return 'Finish what you are doing first.';
  if (s.carded) return 'You can play one card a turn.';
  const own = (s.cards[p] ?? []).filter((held) => held.kind === card);
  if (own.length === 0) return 'You don’t have that card.';
  if (own.every((held) => held.turn === s.turns))
    return 'You can’t play a card in the turn you bought it.';
  if (card === 'builders' && !canLink(s, p))
    return 'There is no place for one of them now.';
  if (card === 'windfall' && total(supplyOf(s)) === 0) return 'The supply is empty.';
  if (card === 'stormcaller' && s.roosts !== undefined && nextToArm(s, p) === null)
    return 'You need another airship in your line to the west.';
  return null;
}

function playCard(s: SkyfolkState, p: PlayerId, intent: Of<'play'>): void {
  const reason = whyNot(s, p, intent.card);
  need(reason === null, 'not_playable', reason ?? '');
  if (intent.card === 'windfall') {
    const supply = supplyOf(s);
    const count = Math.min(2, total(supply));
    need(total(intent.goods) === count, 'wrong_number', `Take ${count}.`);
    need(has(supply, intent.goods), 'no_supply', 'The supply doesn’t have that.');
  }
  const held = s.cards[p] ?? [];
  const used = held.findIndex((c) => c.kind === intent.card && c.turn !== s.turns);
  s.cards[p] = held.filter((_, i) => i !== used);
  s.carded = true;
  silence(s);
  tell(s, { type: 'played', by: p, card: intent.card });
  switch (intent.card) {
    case 'stormcaller':
      if (s.roosts !== undefined) {
        const at = nextToArm(s, p);
        if (at === null) return;
        s.stormships = [...(s.stormships ?? []), at];
        tell(s, { type: 'armed', by: p, at });
        return;
      }
      s.callers[p] = (s.callers[p] ?? 0) + 1;
      findCircle(s);
      s.step = { kind: 'storm' };
      return;
    case 'builders':
      s.step = {
        kind: 'bridges',
        left: Math.min(
          2,
          piecesLeft(s, p, 'bridge') +
            (s.board.map === undefined ? 0 : piecesLeft(s, p, 'airship')),
        ),
      };
      return;
    case 'windfall':
      change(s, p, intent.goods);
      tell(s, { type: 'windfall', by: p, goods: intent.goods });
      return;
    case 'gathering': {
      const { good } = intent;
      const from: Record<PlayerId, number> = {};
      for (const q of s.players) {
        const count = handOf(s, q)[good];
        if (q === p || count === 0) continue;
        from[q] = count;
        change(s, q, only(good, -count));
        change(s, p, only(good, count));
      }
      tell(s, { type: 'gathered', by: p, good, from });
    }
  }
}

function supplyTrade(s: SkyfolkState, p: PlayerId, trade: Trade): void {
  need(s.step.kind === 'act', 'not_now', 'Roll the dice first.');
  need(fitsRates(trade, ratesOf(s, p)), 'wrong_rate', 'The supply asks another price.');
  need(has(handOf(s, p), gives(trade)), 'not_yours', 'You don’t have those goods.');
  need(has(supplyOf(s), gains(trade)), 'no_supply', 'The supply doesn’t have that.');
  change(s, p, trade);
  tell(s, { type: 'traded', by: p, with: null, trade });
  newHand(s);
}

/** Two players agree; only what the two of them hold can still stop it. */
function deal(s: SkyfolkState, p: PlayerId, { with: other, trade }: Of<'deal'>): void {
  const answer = s.talk.answers[other];
  const agreed =
    answer?.kind === 'trade'
      ? answer.trade
      : answer?.kind === 'yes'
        ? s.talk.offer?.trade
        : undefined;
  need(
    agreed !== undefined && sameTrade(agreed, trade),
    'changed',
    'That trade is no longer on the table.',
  );
  need(has(handOf(s, p), gives(trade)), 'not_yours', 'You don’t have those goods.');
  need(has(handOf(s, other), gains(trade)), 'not_theirs', 'They can’t trade that now.');
  change(s, p, trade);
  change(s, other, reversed(trade));
  tell(s, { type: 'traded', by: p, with: other, trade });
  silence(s);
}

/** The turn goes on, in a large game first to whoever is paired with the one who had it. */
function end(s: SkyfolkState, p: PlayerId): void {
  const partner = partnerOf(s.players, s);
  if (partner !== null) startTurn(s, partner, true);
  // On from whoever had the first of the pair.
  else startTurn(s, nextAfter(s, p, s.second ? s.players.length - PAIRED + 1 : 1));
}

function speak(s: SkyfolkState, p: PlayerId, intent: SkyfolkIntent): void {
  need(
    intent.type === 'answer' || intent.type === 'propose' || intent.type === 'retract',
    'not_your_turn',
    'It is not your turn.',
  );
  need(s.step.kind === 'act' && !s.second, 'not_now', 'There is no trading now.');
  if (intent.type === 'retract') {
    const { [p]: said, ...rest } = s.talk.answers;
    need(said !== undefined, 'not_now', 'You have nothing to take back.');
    s.talk.answers = rest;
    return;
  }
  if (intent.type === 'propose') {
    const { trade } = intent;
    need(isTrade(trade), 'no_gift', 'A trade has something on both sides.');
    // Seen from whoever's turn it is, so what they gain is what you give.
    need(has(handOf(s, p), gains(trade)), 'not_yours', 'You don’t have those goods.');
    s.talk.answers[p] = { kind: 'trade', trade };
    return;
  }
  const { offer } = s.talk;
  need(offer?.id === intent.offer, 'changed', 'That offer is no longer on the table.');
  need(
    !intent.yes || has(handOf(s, p), gains(offer.trade)),
    'not_yours',
    'You don’t have those goods.',
  );
  s.talk.answers[p] = { kind: intent.yes ? 'yes' : 'no' };
}

function act(s: SkyfolkState, p: PlayerId, intent: SkyfolkIntent): void {
  need(s.step.kind !== 'over', 'finished', 'The game is over.');
  if (intent.type === 'begin' || intent.type === 'again') {
    need(s.step.kind === 'board', 'not_now', 'The game has begun.');
    need(
      intent.type === 'begin' || !s.step.fixed,
      'fixed',
      'This map is always the same.',
    );
    need(p === s.host, 'not_host', 'The host settles on an island.');
    if (intent.type === 'again') layIsland(s);
    else askForFirst(s, s.players);
    return;
  }
  if (s.step.kind === 'board' && intent.type === 'storm') {
    need(p === s.host, 'not_host', 'The host settles on an island.');
    need(s.step.storms?.includes(intent.to) === true, 'nowhere', 'It begins over a 12.');
    s.storm = intent.to;
    tell(s, { type: 'storm', by: p, to: intent.to });
    return;
  }
  need(s.step.kind !== 'board', 'not_now', 'The host is still choosing an island.');
  if (s.step.kind === 'first') {
    need(intent.type === 'roll', 'not_now', 'First roll for the first turn.');
    throwForFirst(s, p, s.step);
    return;
  }
  if (intent.type === 'return') {
    giveBack(s, p, intent.goods);
    return;
  }
  if (intent.type === 'pick') {
    pick(s, p, intent.goods);
    return;
  }
  if (p !== s.turn) {
    speak(s, p, intent);
    return;
  }
  switch (intent.type) {
    case 'place':
      place(s, p, intent);
      return;
    case 'roll':
      roll(s, p);
      return;
    case 'storm':
      moveStorm(s, p, intent.to);
      return;
    case 'raid':
      moveRaider(s, p, intent.to);
      return;
    case 'steal':
      need(
        s.step.kind === 'steal' &&
          (intent.kite ? (s.step.kites ?? []) : s.step.from).includes(intent.from),
        'not_there',
        'There is nothing to take from them there.',
      );
      steal(s, p, intent.from, intent.kite);
      return;
    case 'build':
      build(s, p, intent.what, intent.at);
      return;
    case 'buy':
      buy(s, p);
      return;
    case 'play':
      playCard(s, p, intent);
      return;
  }
  need(s.step.kind === 'act', 'not_now', 'Finish what you are doing first.');
  switch (intent.type) {
    case 'sail':
      sail(s, p, intent.from, intent.to);
      return;
    case 'supply':
      supplyTrade(s, p, intent.trade);
      return;
    case 'offer':
      need(!s.second, 'only_supply', 'Now you can only trade with the supply.');
      need(isTrade(intent.trade), 'no_gift', 'A trade has something on both sides.');
      need(
        has(handOf(s, p), gives(intent.trade)),
        'not_yours',
        'You don’t have those goods.',
      );
      silence(s);
      s.offers += 1;
      s.talk.offer = { id: s.offers, trade: intent.trade };
      return;
    case 'withdraw':
      silence(s);
      return;
    case 'decline': {
      const { [intent.with]: _, ...rest } = s.talk.answers;
      s.talk.answers = rest;
      return;
    }
    case 'deal':
      deal(s, p, intent);
      return;
    case 'attack':
      attack(s, p);
      return;
    case 'claim':
      claim(s, p, intent.wonder);
      return;
    case 'raise':
      raise(s, p);
      return;
    case 'end':
      end(s, p);
      return;
    default:
      need(false, 'your_turn', 'It is your turn: make an offer of your own.');
  }
}

export function apply(
  state: SkyfolkState,
  player: PlayerId,
  intent: SkyfolkIntent,
): ApplyResult<SkyfolkState> {
  const s = { ...draft(state), before: state.total };
  try {
    need(s.players.includes(player), 'not_playing', 'You are not in this game.');
    act(s, player, intent);
  } catch (e) {
    if (e instanceof Refused)
      return { ok: false, error: { code: e.code, message: e.message } };
    throw e;
  }
  findWinner(s);
  // Everyone throws for the first turn at once, and sees it one after the other.
  const goesOn = stepKey(s) === stepKey(state) || state.step.kind === 'first';
  s.shows = (goesOn ? state.shows : 0) + lengthOfAll(latest(s));
  s.moves += 1;
  return { ok: true, state: s };
}
