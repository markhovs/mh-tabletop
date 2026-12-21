/** What the sign above your hand says, and what it offers when something is up to you. */
import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from '../content/cards';
import { refusals } from '../content/messages';
import { buttons, hints, signs } from '../content/signs';
import { kindOf } from '../deck';
import type { CardId, Intent, ShootoutView } from '../types';
import { type Focus, heals, type Outcome, ownMove, targets, tooMany } from './play';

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

export function sign(view: ShootoutView, focus: Focus | null, nameOf: NameOf): string {
  const { asking, won } = view;
  if (won !== null || asking === null) return signs.over;
  if (focus?.on === 'take') return signs.takeFrom(nameOf(focus.target));
  if (focus?.on === 'heal') return signs.payForLife;
  const extra = tooMany(view);
  const chosen = focus?.on === 'discard' ? focus.cards.length : 0;
  if (chosen > 0 && chosen < extra) return signs.discardMore(extra - chosen);
  const name = (id: PlayerId | null) =>
    id === null || id === view.you ? null : nameOf(id);
  const at = name(asking.player);
  const by = name(asking.by);
  const character = view.people[asking.player]?.character;
  switch (asking.t) {
    case 'dodge':
      return signs.shot(by, at, asking.needs);
    case 'ambush':
      return signs.ambush(by, at);
    case 'duel':
      return signs.duel(by, at);
    case 'last-chance':
      return signs.lastChance(at, asking.needs);
    case 'pick':
      return signs.store(at);
    case 'put-back':
      return signs.putBack(at);
    case 'choose':
      return asking.why === null ? signs.turn(at) : signs.flipped[asking.why](at);
    case 'discard':
      return signs.tooMany(
        at,
        view.hand.length - (view.people[asking.player]?.lives ?? 0),
      );
    case 'draw':
      return character === 'first-from-hand'
        ? signs.firstFromHand(at)
        : signs.firstFromDiscard(at);
    default:
      return signs.turn(at);
  }
}

/** What to call a move that a card makes by itself. */
function nameFor(move: Intent, view: ShootoutView): string {
  if (move.type === 'discard') return buttons.discard;
  if (move.type !== 'pick') return buttons.play;
  const { t } = view.asking ?? {};
  if (t === 'put-back') return buttons.putBack;
  return t === 'choose' ? buttons.thisOne : buttons.take;
}

const about = (card: CardId) => {
  const { name, text } = cards[kindOf(card)];
  return { card, title: name, text };
};

/** A card that is held up, to read and perhaps to play. */
function held(view: ShootoutView, card: CardId): BillContent {
  const move = ownMove(view, card);
  const why = view.stuck[card];
  const aiming = targets(view, { on: 'card', card }).size > 0;
  return {
    ...about(card),
    hint: aiming ? hints.aim : why === undefined ? null : refusals[why],
    buttons: [
      ...(move === null ? [] : [{ label: nameFor(move, view), to: { send: move } }]),
      ...(heals(view, card)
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
function taking(view: ShootoutView, { card, target, take }: Focus & { on: 'take' }) {
  if (take === null) return null;
  const move: Intent = { type: 'play', card, target, take };
  const label = kindOf(card) === 'steal' ? buttons.steal : buttons.drop;
  const what =
    take === 'hand'
      ? {
          card: null,
          title: hints.fromHand,
          text: hints.anyFromHand(view.people[target]?.cards ?? 0),
        }
      : about(take);
  return { ...what, hint: null, buttons: [{ label, to: { send: move } }] };
}

/** What you can do about what you are asked, besides playing a card. */
function answers(view: ShootoutView): BillButton[] {
  const last = view.asking?.t === 'last-chance';
  const ways = view.moves.flatMap((move): BillButton[] => {
    switch (move.type) {
      case 'barrel':
        return [{ label: buttons.barrel, to: { send: move } }];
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
  if (focus?.on === 'card') return held(view, focus.card);
  if (focus?.on === 'take') return taking(view, focus);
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
    const cards = focus?.cards ?? [];
    return {
      ...question,
      buttons: [
        {
          label: extra === 1 ? buttons.discard : buttons.discardThem,
          to:
            cards.length === extra
              ? { send: { type: 'discard', cards: [...cards] } }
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
