/** What the sign above your hand says, and what it offers when something is up to you. */
import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { refusals } from '../content/messages';
import { buttons, hints, questions, signs, suitNames } from '../content/signs';
import { kindOf } from '../deck';
import type { CardId, CharacterId, Intent, ShootoutView, Suit } from '../types';
import {
  abilityOf,
  type Focus,
  heals,
  lenders,
  needsPay,
  type Outcome,
  ownMove,
  shotAtCard,
  swapping,
  type Take,
  targets,
  tooMany,
} from './play';

type NameOf = (id: PlayerId) => string;

export interface BillButton {
  label: string;
  /** What it does, or `null` while something is still missing. */
  to: Outcome | null;
  /** It backs out of something, beside the answer that matters: drawn as plain wood. */
  quiet?: true;
  /** The suit it names, drawn instead of its label. */
  suit?: Suit;
}

export interface BillContent {
  /** The card it is about. */
  card: CardId | null;
  title: string;
  text: string | null;
  hint: string | null;
  buttons: BillButton[];
  /** A question with something to read under it. */
  asking?: true;
  /** Whose face it shows. */
  portrait?: CharacterId;
}

/** Whether a player has this ability now, their own or borrowed. */
const has = (view: ShootoutView, id: PlayerId | null, character: CharacterId) => {
  const person = view.people[id ?? ''];
  return person?.character === character || person?.borrowed === character;
};

/** The ability you are choosing cards for, and what the sign says about it. */
function abilitySign(view: ShootoutView, chosen: number): string {
  const which = abilityOf(view);
  return which === null ? signs.turn(null) : signs.ability[which](chosen);
}

/** Whether what is chosen from `target` is what a shot is for. */
const firing = (view: ShootoutView, { card, target }: Focus & { on: 'take' }) =>
  view.moves.some(
    (move) =>
      shotAtCard(move) &&
      move.type === 'play' &&
      move.card === card &&
      move.target === target,
  );

/** The pile the turn's cards come from. */
const drawnFrom = ({ events }: ShootoutView) =>
  events?.now === 'old-mine' ? 'discards' : 'deck';

const guessing = ({ asking }: ShootoutView) =>
  asking?.t === 'guess' && asking.needs > 0 ? questions.guessAgain : questions.guess;

/** Who you could become. */
function becoming(view: ShootoutView) {
  const spare = view.people[view.you ?? '']?.spare ?? null;
  if (spare === null) return { title: signs.turn(null), text: null };
  const { name, text } = characters[spare];
  return { ...questions.become(name, text), portrait: spare };
}

/** What you can do on your turn, where an event says something about it. */
function yourTurn({ events, moves }: ShootoutView): string {
  const { suit = null, must = null } = events ?? {};
  if (must !== null && !moves.some(({ type }) => type === 'end')) {
    return signs.must(cards[kindOf(must)].name);
  }
  return suit === null ? signs.turn(null) : signs.onlySuit(suit);
}

export function sign(view: ShootoutView, focus: Focus | null, nameOf: NameOf): string {
  const { asking, won } = view;
  if (won !== null || asking === null) return signs.over;
  if (focus?.on === 'take') {
    if (firing(view, focus)) return signs.shootAtWhat(nameOf(focus.target));
    return focus.target === view.you
      ? signs.takeOwn
      : signs.takeFrom(nameOf(focus.target));
  }
  if (focus?.on === 'heal') return signs.payForLife;
  if (focus?.on === 'ability') return abilitySign(view, focus.cards.length);
  if (focus?.on === 'card' && focus.pay === undefined && needsPay(view, focus.card)) {
    if (isShot(focus.card)) return signs.secondShot;
    return signs.payWith(cards[kindOf(focus.card)].name);
  }
  const extra = tooMany(view);
  const chosen = focus?.on === 'discard' ? focus.cards.length : 0;
  if (chosen > 0 && chosen < extra) return signs.discardMore(extra - chosen);
  const name = (id: PlayerId | null) =>
    id === null || id === view.you ? null : nameOf(id);
  const at = name(asking.player);
  const by = name(asking.by);
  switch (asking.t) {
    case 'dodge':
      if (asking.flinch) return signs.flinch(at);
      if (asking.at !== null) {
        return signs.shotAtCard(by, at, cards[kindOf(asking.at)].name);
      }
      if (asking.by === null) return signs.shotPerCard(at);
      return signs.shot(by, at, asking.needs);
    case 'ambush':
      return signs.ambush(by, at);
    case 'duel':
      return signs.duel(by, at);
    case 'last-chance':
      // Where no beer helps, only an ability can.
      return at === null && !view.moves.some(({ type }) => type === 'answer')
        ? signs.lastCards
        : signs.lastChance(at, asking.needs);
    case 'pick':
      return signs.store(at);
    case 'put-back':
      return at === null && keepsOne(view)
        ? signs.keepOne(drawnFrom(view))
        : signs.putBack(at, drawnFrom(view));
    case 'suit':
      return at === null ? questions.suit.title : signs.namesSuit(at);
    case 'guess':
      return at === null ? guessing(view).title : signs.guesses(at);
    case 'become':
      return at === null ? becoming(view).title : signs.becomes(at);
    case 'give-life':
      return at === null ? questions.giveLife.title : signs.givesLife(at);
    case 'swap':
      return at === null ? questions.swap.title : signs.swaps(at);
    case 'shed':
      return at === null ? questions.shed.title : signs.sheds(at);
    case 'choose':
      return asking.why === null ? signs.turn(at) : signs.flipped[asking.why](at);
    case 'discard':
      return signs.tooMany(at, asking.needs);
    case 'draw':
      if (view.moves.some(({ type }) => type === 'drink')) return questions.drink.title;
      if (has(view, asking.player, 'first-from-hand')) return signs.firstFromHand(at);
      if (has(view, asking.player, 'draw-from-table')) return signs.firstFromTable(at);
      return signs.firstFromDiscard(at);
    case 'borrow':
      return signs.borrow(at);
    case 'give':
      return signs.give(at, by);
    case 'brawl':
      return signs.brawl(at, by);
    case 'inherit':
      return signs.inherit(at, by);
    default:
      return at === null ? yourTurn(view) : signs.turn(at);
  }
}

/** Of the cards that go with another: whether that one is fired, too, rather than paid. */
const isShot = (card: CardId) => cards[kindOf(card)].pays === undefined;

/** Whether the card you choose from those you look at is the one you keep, not the one that goes back. */
const keepsOne = ({ private: looked, asking }: ShootoutView) =>
  looked.length - (asking?.needs ?? 0) === 1;

/** What to call a move that a card makes by itself. */
function nameFor(move: Intent, view: ShootoutView, nameOf: NameOf): string {
  if (move.type === 'discard') return buttons.discard;
  if (move.type === 'use') return buttons.use;
  if (move.type === 'take') {
    if (view.asking?.t === 'shed') return buttons.giveUp;
    return view.asking?.t === 'brawl' ? buttons.thisCard : buttons.take;
  }
  if (move.type !== 'pick') return buttons.play;
  const { t, by } = view.asking ?? {};
  if (t === 'give' && by !== null && by !== undefined) return buttons.giveTo(nameOf(by));
  if (t === 'put-back') return keepsOne(view) ? buttons.keepIt : buttons.putBack;
  return t === 'choose' ? buttons.thisOne : buttons.take;
}

/** What a card on offer, in hand or on the table is, for the bill about it. */
const about = (view: ShootoutView, card: Take, target: PlayerId | null = null) => {
  if (card === 'hand') {
    const held = view.people[target ?? view.asking?.by ?? '']?.cards ?? 0;
    return { card: null, title: hints.fromHand, text: hints.anyFromHand(held) };
  }
  const { name, text } = cards[kindOf(card)];
  return { card, title: name, text };
};

/** A card that is held up, to read and perhaps to play. */
function held(
  view: ShootoutView,
  focus: Focus & { on: 'card' },
  nameOf: NameOf,
): BillContent {
  const { card, pay } = focus;
  const move = ownMove(view, card, pay);
  const why = card === 'hand' ? undefined : view.stuck[card];
  const aiming = targets(view, focus).size > 0;
  const paying = pay === undefined && card !== 'hand' && needsPay(view, card);
  const shooting = card !== 'hand' && isShot(card);
  // Another shot can go with it, but doesn't have to.
  const both =
    pay === undefined &&
    view.moves.some((way) => way.type === 'play' && way.card === card && way.pay);
  const hint = paying
    ? shooting
      ? hints.second
      : hints.payWith
    : aiming
      ? both
        ? hints.both
        : hints.aim
      : why === undefined
        ? null
        : refusals[why];
  return {
    ...about(view, card),
    hint,
    buttons: [
      ...(move === null
        ? []
        : [{ label: nameFor(move, view, nameOf), to: { send: move } }]),
      ...(card !== 'hand' && heals(view, card)
        ? [
            {
              label: buttons.payForLife,
              to: { focus: { on: 'heal', cards: [card] } as const },
            },
          ]
        : []),
    ],
  };
}

/** The card of someone else's that was chosen. */
function taking(
  view: ShootoutView,
  focus: Focus & { on: 'take' },
  nameOf: NameOf,
): BillContent | null {
  const { card, target, take, pay } = focus;
  // A shot can also be for whoever is behind the cards.
  const plain = view.moves.find(
    (way) =>
      way.type === 'play' &&
      way.card === card &&
      way.target === target &&
      way.take === undefined &&
      way.pay === pay,
  );
  const shoot: BillButton[] =
    plain === undefined
      ? []
      : [{ label: buttons.shootAt(nameOf(target)), to: { send: plain } }];
  if (take === null) {
    return plain === undefined
      ? null
      : {
          card: null,
          title: signs.shootAtWhat(nameOf(target)),
          text: null,
          hint: null,
          buttons: shoot,
        };
  }
  const move = view.moves.find((way) => {
    if (card === null)
      return way.type === 'take' && way.from === target && way.card === take;
    return (
      (way.type === 'play' || way.type === 'use') &&
      way.card === card &&
      way.target === target &&
      way.take === take &&
      (way.type === 'use' || way.pay === pay)
    );
  });
  // A card taken goes to your hand; one dropped is only gone.
  const keeps =
    card === null || ['steal', 'honky-tonk', 'covered-wagon'].includes(kindOf(card));
  const what = about(view, take, target);
  const label = firing(view, focus)
    ? buttons.shootAt(what.title)
    : keeps
      ? buttons.steal
      : buttons.drop;
  return {
    ...what,
    hint: null,
    buttons: [...(move === undefined ? [] : [{ label, to: { send: move } }]), ...shoot],
  };
}

/** Someone's ability, to read before it is borrowed. */
function borrowing(
  view: ShootoutView,
  from: PlayerId,
  nameOf: NameOf,
): BillContent | null {
  const move = lenders(view).get(from);
  if (move === undefined) return null;
  const { name, text } = characters[move.character];
  return {
    card: null,
    title: name,
    text,
    hint: hints.borrow(nameOf(from)),
    buttons: [{ label: buttons.borrow, to: { send: move } }],
  };
}

/** Choosing the cards an ability costs. */
function costing(view: ShootoutView, focus: Focus & { on: 'ability' }): BillContent {
  const [one] = focus.cards;
  const which = abilityOf(view);
  // What it costs is a card, or for one of them a life.
  const move = view.moves.find(
    (way) =>
      way.type === 'ability' &&
      way.target === undefined &&
      (which === 'life-for-cards'
        ? way.cards === undefined
        : way.cards?.length === 1 && way.cards[0] === one),
  );
  const label =
    which === 'life-for-cards'
      ? buttons.giveUpLife
      : which === 'any-store'
        ? buttons.openStore
        : buttons.trade;
  return {
    card: null,
    title: abilitySign(view, focus.cards.length),
    text: null,
    hint: null,
    buttons: [
      ...(move === undefined || which === 'two-for-shot'
        ? []
        : [{ label, to: { send: move } }]),
      { label: buttons.neverMind, to: { focus: null }, quiet: true },
    ],
  };
}

/** What you can do about what you are asked, besides playing a card from your hand. */
function answers(view: ShootoutView): BillButton[] {
  const { asking } = view;
  const last = asking?.t === 'last-chance';
  const sources = view.moves.filter(({ type }) => type === 'draw' || type === 'take');
  const ways = view.moves.flatMap((move): BillButton[] => {
    switch (move.type) {
      case 'barrel':
        return [{ label: buttons.barrel, to: { send: move } }];
      case 'use':
        // A card in front of you that stops the shot.
        return view.asking?.t === 'dodge'
          ? [
              {
                label: buttons.cancelWith(cards[kindOf(move.card)].name),
                to: { send: move },
              },
            ]
          : [];
      case 'give-in':
        return [
          {
            label: last
              ? buttons.goDown
              : asking?.flinch
                ? buttons.flinch
                : asking?.at != null
                  ? buttons.loseCard(cards[kindOf(asking.at)].name)
                  : buttons.takeTheHit,
            to: { send: move },
          },
        ];
      case 'draw':
        if (view.moves.some(({ type }) => type === 'drink') && sources.length === 1)
          return [{ label: buttons.drawCards, to: { send: move } }];
        // Another player's hand is drawn from by tapping them.
        if (move.from === 'deck')
          return [{ label: buttons.fromDeck, to: { send: move } }];
        return move.from === 'discard'
          ? [{ label: buttons.fromDiscard, to: { send: move } }]
          : [];
      case 'drink':
        return [{ label: buttons.gainLife, to: { send: move } }];
      case 'name':
        return [{ label: suitNames[move.suit], suit: move.suit, to: { send: move } }];
      case 'guess':
        return [
          {
            label: buttons[move.colour],
            to: { send: move },
            // Black on plain wood, beside red.
            ...(move.colour === 'black' && { quiet: true }),
          },
        ];
      case 'become':
        return [{ label: buttons.become, to: { send: move } }];
      case 'pass':
        return [{ label: declining(view), to: { send: move }, quiet: true }];
      default:
        return [];
    }
  });
  const pays = last && view.moves.some((move) => move.type === 'heal');
  const pay: BillButton = {
    label: buttons.payForLife,
    to: { focus: { on: 'heal', cards: [] } },
  };
  // Giving in comes last.
  return [...(pays ? [pay] : []), ...ways.toSorted((a, b) => rank(a) - rank(b))];
}

/** What saying no is called. */
function declining({ asking }: ShootoutView): string {
  switch (asking?.t) {
    case 'become':
      return buttons.stay;
    case 'give-life':
      return buttons.keepIt;
    case 'swap':
      return buttons.keepAll;
    default:
      return buttons.stop;
  }
}

/** Gaining a life comes before drawing instead; giving in and saying no come last. */
const rank = ({ to, quiet }: BillButton) => {
  const move = to !== null && 'send' in to ? to.send.type : null;
  if (move === 'drink') return 0;
  // Both colours come before stopping, whichever is on plain wood.
  if (move === 'guess') return 1;
  return move === 'give-in' || quiet ? 2 : 1;
};

/** Where on the table your first card can also come from, for those who need no button for it. */
function elsewhere(view: ShootoutView): string | null {
  if (has(view, view.you, 'first-from-hand')) return signs.firstFromHand(null);
  return has(view, view.you, 'draw-from-table') ? signs.firstFromTable(null) : null;
}

/** What an event asks you, with what there is to read about it. */
function asked(view: ShootoutView): Partial<BillContent> | null {
  if (view.asking?.player !== view.you) return null;
  switch (view.asking?.t) {
    case 'suit':
      return questions.suit;
    case 'guess':
      return guessing(view);
    case 'become':
      return becoming(view);
    case 'give-life':
      return questions.giveLife;
    case 'swap':
      return questions.swap;
    case 'shed':
      return questions.shed;
    case 'draw':
      return view.moves.some(({ type }) => type === 'drink')
        ? { ...questions.drink, text: elsewhere(view) }
        : null;
    default:
      return null;
  }
}

/** Everything that is up to you right now and isn't a tap on the table. */
export function bill(
  view: ShootoutView,
  focus: Focus | null,
  nameOf: NameOf,
): BillContent | null {
  if (view.won !== null) return null;
  if (focus?.on === 'card') return held(view, focus, nameOf);
  if (focus?.on === 'take') return taking(view, focus, nameOf);
  if (focus?.on === 'ability') return costing(view, focus);
  if (focus?.on === 'borrow') return borrowing(view, focus.from, nameOf);
  const question = {
    card: null,
    title: sign(view, focus, nameOf),
    text: null,
    hint: null,
  };
  if (focus?.on === 'heal') {
    const [one, two] = focus.cards;
    const ready = one !== undefined && two !== undefined;
    return {
      ...question,
      buttons: [
        {
          label: buttons.gainLife,
          to: ready ? { send: { type: 'heal', cards: [one, two] } } : null,
        },
        { label: buttons.neverMind, to: { focus: null }, quiet: true },
      ],
    };
  }
  const extra = tooMany(view);
  if (extra > 0 && (focus === null || focus.on === 'discard')) {
    const chosen = focus?.cards ?? [];
    return {
      ...question,
      buttons: [
        {
          label: extra === 1 ? buttons.discard : buttons.discardThem,
          to:
            chosen.length === extra
              ? { send: { type: 'discard', cards: [...chosen] } }
              : null,
        },
        // Until a card has gone, ending the turn can still be taken back.
        ...(view.moves.some(({ type }) => type === 'keep-playing')
          ? [
              {
                label: buttons.keepPlaying,
                to: { send: { type: 'keep-playing' } },
                quiet: true,
              } as const,
            ]
          : []),
      ],
    };
  }
  const ways = answers(view);
  const event = asked(view);
  if (event !== null) {
    const cards = focus?.on === 'swap' ? focus.cards : [];
    const swap: BillButton = {
      label: buttons.swap(cards.length),
      to: cards.length === 0 ? null : { send: { type: 'swap', cards: [...cards] } },
    };
    return {
      ...question,
      ...event,
      asking: true,
      buttons: [...(swapping(view) ? [swap] : []), ...ways],
    };
  }
  return ways.length === 0 ? null : { ...question, buttons: ways };
}
