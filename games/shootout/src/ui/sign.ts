/** What the sign above your hand says, and what it offers when something is up to you. */
import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { refusals } from '../content/messages';
import { buttons, hints, signs } from '../content/signs';
import { kindOf } from '../deck';
import type { CardId, CharacterId, Intent, ShootoutView } from '../types';
import {
  abilityOf,
  type Focus,
  heals,
  lenders,
  needsPay,
  type Outcome,
  ownMove,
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
}

export interface BillContent {
  /** The card it is about. */
  card: CardId | null;
  title: string;
  text: string | null;
  hint: string | null;
  buttons: BillButton[];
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

export function sign(view: ShootoutView, focus: Focus | null, nameOf: NameOf): string {
  const { asking, won } = view;
  if (won !== null || asking === null) return signs.over;
  if (focus?.on === 'take') {
    return focus.target === view.you
      ? signs.takeOwn
      : signs.takeFrom(nameOf(focus.target));
  }
  if (focus?.on === 'heal') return signs.payForLife;
  if (focus?.on === 'ability') return abilitySign(view, focus.cards.length);
  if (focus?.on === 'card' && focus.pay === undefined && needsPay(view, focus.card)) {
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
      return signs.shot(by, at, asking.needs);
    case 'ambush':
      return signs.ambush(by, at);
    case 'duel':
      return signs.duel(by, at);
    case 'last-chance':
      // With two left no beer helps, so only an ability can.
      return at === null && Object.values(view.people).filter((p) => !p.out).length <= 2
        ? signs.lastCards
        : signs.lastChance(at, asking.needs);
    case 'pick':
      return signs.store(at);
    case 'put-back':
      return signs.putBack(at);
    case 'choose':
      return asking.why === null ? signs.turn(at) : signs.flipped[asking.why](at);
    case 'discard':
      return signs.tooMany(at, asking.needs);
    case 'draw':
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
      return signs.turn(at);
  }
}

/** What to call a move that a card makes by itself. */
function nameFor(move: Intent, view: ShootoutView, nameOf: NameOf): string {
  if (move.type === 'discard') return buttons.discard;
  if (move.type === 'use') return buttons.use;
  if (move.type === 'take')
    return view.asking?.t === 'brawl' ? buttons.thisCard : buttons.take;
  if (move.type !== 'pick') return buttons.play;
  const { t, by } = view.asking ?? {};
  if (t === 'give' && by !== null && by !== undefined) return buttons.giveTo(nameOf(by));
  if (t === 'put-back') return buttons.putBack;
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
  const hint = paying
    ? hints.payWith
    : aiming
      ? hints.aim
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
function taking(view: ShootoutView, focus: Focus & { on: 'take' }): BillContent | null {
  const { card, target, take, pay } = focus;
  if (take === null) return null;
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
  const label = keeps ? buttons.steal : buttons.drop;
  return {
    ...about(view, take, target),
    hint: null,
    buttons: move === undefined ? [] : [{ label, to: { send: move } }],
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
  const last = view.asking?.t === 'last-chance';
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
          { label: last ? buttons.goDown : buttons.takeTheHit, to: { send: move } },
        ];
      case 'draw':
        // Another player's hand is drawn from by tapping them.
        if (move.from === 'deck')
          return [{ label: buttons.fromDeck, to: { send: move } }];
        return move.from === 'discard'
          ? [{ label: buttons.fromDiscard, to: { send: move } }]
          : [];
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

const rank = ({ label }: BillButton) =>
  Number(label === buttons.takeTheHit || label === buttons.goDown);

/** Everything that is up to you right now and isn't a tap on the table. */
export function bill(
  view: ShootoutView,
  focus: Focus | null,
  nameOf: NameOf,
): BillContent | null {
  if (view.won !== null) return null;
  if (focus?.on === 'card') return held(view, focus, nameOf);
  if (focus?.on === 'take') return taking(view, focus);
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
  return ways.length === 0 ? null : { ...question, buttons: ways };
}
