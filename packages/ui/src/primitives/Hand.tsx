import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { Card } from './Card';
import { useReducedMotionSafe } from './motion';

export interface HandCard {
  /**
   * Give a `PlayedCard` the same id, and the card flies from the hand to it.
   * Only one card with an id may fly at a time; see `flies`.
   */
  id: string;
  /** What a screen reader says for this card. */
  label: string;
  face: ReactNode;
  disabled?: boolean;
}

export interface HandProps {
  label: string;
  cards: readonly HandCard[];
  onPlay(id: string): void;
  /** Nothing can be played, e.g. while a move is waiting for the server. */
  disabled?: boolean;
  /**
   * Where new cards are dealt from, such as the deck, in px from the top left
   * of the window. Without it they rise from below the hand.
   */
  dealFrom?(): { x: number; y: number } | null;
  /** False for a second look at cards that are also somewhere else, such as a close-up of the hand. */
  flies?: boolean;
}

/** How far a card must be dragged up to be played, in px. */
const PLAY_DISTANCE = 60;
/** Degrees between neighbouring cards in the fan. */
const FAN = 6;
/**
 * How far below its own middle a card in the fan turns, in piece steps: a
 * card is 24 steps tall, and turns a little below its bottom edge.
 */
const PIVOT = 24 * 0.7;

/** Where turning `degrees` around the fan's pivot moves a card's middle. */
function fanned(degrees: number) {
  const angle = (degrees * Math.PI) / 180;
  const steps = (n: number) => `calc(var(--og-step) * ${n.toFixed(3)})`;
  return {
    left: steps(Math.sin(angle) * PIVOT),
    top: steps((1 - Math.cos(angle)) * PIVOT),
  };
}

const sameCards = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/** Between one card setting off and the next, when several are dealt, in ms. */
const DEAL_GAP = 50;
const DEAL_TIME = 380;

/** A card's place in the hand. A card that is new to the hand is dealt into it. */
function Dealt({
  order,
  tilt,
  from,
  children,
}: {
  /** Its turn among the cards dealt together. */
  order: number;
  /** How far it is turned in the fan, in degrees. */
  tilt: number;
  from: HandProps['dealFrom'];
  children: ReactNode;
}) {
  const place = useRef<HTMLSpanElement>(null);
  const calm = useReducedMotionSafe();
  // Only what was true when the card arrived matters: it is dealt once.
  const [arrival] = useState({ order, from, calm });
  useLayoutEffect(() => {
    const element = place.current;
    if (element === null || arrival.calm) return;
    let deal: Animation | undefined;
    // Just before the first paint, when the table has taken its final shape.
    const start = requestAnimationFrame(() => {
      const box = element.getBoundingClientRect();
      const deck = arrival.from?.() ?? null;
      const x = deck === null ? 0 : deck.x - (box.left + box.width / 2);
      const y = deck === null ? box.height : deck.y - (box.top + box.height / 2);
      deal = element.animate(
        [
          { translate: `${x}px ${y}px`, scale: 0.7, opacity: 0 },
          { opacity: 1, offset: 0.3 },
          { translate: '0px 0px', scale: 1, opacity: 1 },
        ],
        {
          duration: DEAL_TIME,
          delay: arrival.order * DEAL_GAP,
          easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
          fill: 'backwards',
        },
      );
    });
    return () => {
      cancelAnimationFrame(start);
      deal?.cancel();
    };
  }, [arrival]);
  return (
    // The fan's arc is layout, not a transform origin: Motion sets its own origin on cards it moves.
    <span
      ref={place}
      className="relative mx-[max(var(--og-step)*-2,(44px-var(--og-step)*16)/2)] grid"
      style={fanned(tilt)}
    >
      {children}
    </span>
  );
}

/**
 * The player's cards, fanned. Tap a card to lift it and tap again (or drag it
 * up) to play it. With a keyboard, the arrow keys move between cards and
 * Enter or Space plays the one in focus.
 */
export function Hand({
  label,
  cards,
  onPlay,
  disabled = false,
  dealFrom,
  flies = true,
}: HandProps) {
  // The cards as of the last change, to tell which are new and number them.
  const [held, setHeld] = useState<{ ids: readonly string[]; fresh: readonly string[] }>({
    ids: [],
    fresh: [],
  });
  const ids = cards.map((card) => card.id);
  if (!sameCards(ids, held.ids)) {
    setHeld({ ids, fresh: ids.filter((id) => !held.ids.includes(id)) });
  }
  const [focus, setFocus] = useState(0);
  const [lifted, setLifted] = useState<string | null>(null);
  // By card id: Motion keeps a card's first ref callback, so positions would go stale.
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const focusCard = (index: number) => {
    const card = cards[index];
    if (card !== undefined) buttons.current.get(card.id)?.focus();
  };
  // Set when a card is played, so focus can come back once the hand is usable again.
  const returnFocus = useRef(false);

  const playable = (card: HandCard | undefined) =>
    card !== undefined && !card.disabled && !disabled;
  // The one card Tab lands on: the last focused, or else the first that can be played.
  const tabbable = playable(cards[focus])
    ? focus
    : cards.findIndex((card) => playable(card));

  const play = (card: HandCard | undefined) => {
    if (!playable(card) || card === undefined) return;
    setLifted(null);
    returnFocus.current = true;
    onPlay(card.id);
  };

  const target = cards[tabbable]?.id ?? null;
  useEffect(() => {
    if (disabled || !returnFocus.current || target === null) return;
    returnFocus.current = false;
    // Only if focus fell out of the page (the hand was disabled), never stealing it back.
    if (document.activeElement === null || document.activeElement === document.body) {
      buttons.current.get(target)?.focus();
    }
  }, [disabled, target]);

  const move = (from: number, step: 1 | -1) => {
    for (let i = 1; i <= cards.length; i++) {
      const next = (from + step * i + cards.length) % cards.length;
      if (playable(cards[next])) {
        setFocus(next);
        focusCard(next);
        return;
      }
    }
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      move(index, 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(index, -1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      play(cards[index]);
    }
  };

  const middle = (cards.length - 1) / 2;
  return (
    <fieldset
      aria-label={label}
      disabled={disabled}
      className="m-0 flex min-w-0 items-end justify-center border-0 px-4 pt-0 pb-2"
    >
      {cards.map((card, index) => (
        <Dealt
          key={card.id}
          order={Math.max(0, held.fresh.indexOf(card.id))}
          tilt={(index - middle) * FAN}
          from={dealFrom}
        >
          <Card
            // Measured again only when the cards change, not on every update of the table.
            {...(flies ? { layoutId: card.id, layoutDependency: held } : {})}
            ref={(element) => {
              if (element === null) buttons.current.delete(card.id);
              else buttons.current.set(card.id, element);
            }}
            label={card.label}
            face={card.face}
            disabled={!playable(card)}
            selected={lifted === card.id}
            tabIndex={index === tabbable ? 0 : -1}
            tilt={(index - middle) * FAN}
            onFocus={() => setFocus(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
            onClick={() => (lifted === card.id ? play(card) : setLifted(card.id))}
            drag={playable(card) ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={0.6}
            dragSnapToOrigin
            onDragEnd={(_event, info) => {
              if (info.offset.y < -PLAY_DISTANCE) play(card);
            }}
          />
        </Dealt>
      ))}
    </fieldset>
  );
}
