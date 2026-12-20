import * as m from 'motion/react-m';
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { Card } from './Card';
import { SPRING, useReducedMotionSafe } from './motion';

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
   * Where a new card is dealt from, such as the deck, in px from the top left
   * of the window. Without it they rise from below the hand.
   */
  dealFrom?(id: string): { x: number; y: number } | null;
  /** False for a second look at cards that are also somewhere else, such as a close-up of the hand. */
  flies?: boolean;
  /**
   * The card that is lifted, or several, for a game that decides it, such as
   * one whose cards wait for a target. It then stays up until the game says
   * otherwise. Without it, the hand keeps track by itself.
   */
  lifted?: string | readonly string[] | null;
  /**
   * A card was tapped or picked up, and wants to be lifted. Also cards that
   * can't be played: a player may want to read them, and when they choose such
   * a card again it is `null`, to put it down.
   */
  onLift?(id: string | null): void;
  /**
   * Lets a card be dragged anywhere, and says where it was let go, in px from
   * the top left of the window. Without it, dragging a card up plays it.
   */
  onDrop?(id: string, at: { x: number; y: number }): void;
}

/** How far a card must be dragged up to be played, in px. */
const PLAY_DISTANCE = 60;
/** How far a lifted card is up, in px. */
const LIFT = 16;
/** How far a card pops up under the mouse, in px. */
const PEEK = 10;
/** How far a finger may slip and still have tapped the card, in px. */
const TAP_SLIP = 10;
/** Degrees between neighbouring cards in the fan. */
const FAN = 6;
/** Degrees between the outermost two, at most: where there is room, and where there isn't. */
const WIDE_FAN = 60;
const FLAT_FAN = 20;
/** How far the outermost cards lean out of the row in each, in piece steps. */
const WIDE_LEAN = 14;
const FLAT_LEAN = 5;
/** A card's width in piece steps, and how much of one shows beside the next. */
const CARD = 16;
const PITCH = `max(var(--og-step) * ${CARD - 4}, 44px)`;
/** How much of a card shows at the least, in px: still enough to tap. */
const SLIVER = 32;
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
  id,
  order,
  tilt,
  last,
  lifted,
  peeked,
  from,
  children,
}: {
  id: string;
  /** Its turn among the cards dealt together. */
  order: number;
  /** How far it is turned in the fan, in degrees. */
  tilt: number;
  /** Nothing lies over the last card, so it needs its whole width. */
  last: boolean;
  /** Up towards the player, over its neighbours. */
  lifted: boolean;
  /** Under the mouse: up a little, and whole, over the next card. */
  peeked: boolean;
  from: HandProps['dealFrom'];
  children: ReactNode;
}) {
  const place = useRef<HTMLSpanElement>(null);
  const calm = useReducedMotionSafe();
  // Only what was true when the card arrived matters: it is dealt once.
  const [arrival] = useState({ id, order, from, calm });
  useLayoutEffect(() => {
    const element = place.current;
    if (element === null || arrival.calm) return;
    let deal: Animation | undefined;
    // Just before the first paint, when the table has taken its final shape.
    const start = requestAnimationFrame(() => {
      const box = (element.firstElementChild ?? element).getBoundingClientRect();
      const deck = arrival.from?.(arrival.id) ?? null;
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
      data-place
      // Cards share what room there is: each place gives way, down to a sliver, under the next.
      // Its box and the next one stay straight while the cards in them turn, so only cards take taps.
      className={[
        'pointer-events-none relative flex',
        last ? 'shrink-0' : 'shrink',
        peeked ? 'z-20' : lifted ? 'z-10' : '',
      ].join(' ')}
      style={{
        ...fanned(tilt),
        width: last ? `calc(var(--og-step) * ${CARD})` : PITCH,
        minWidth: last ? undefined : SLIVER,
      }}
    >
      {/* Apart from the card: a drag moves the card itself, and would end the lift halfway. */}
      <m.span
        initial={false}
        animate={{ y: calm ? 0 : lifted ? -LIFT : peeked ? -PEEK : 0 }}
        transition={calm ? { duration: 0 } : SPRING}
        className="flex shrink-0 *:pointer-events-auto"
      >
        {children}
      </m.span>
    </span>
  );
}

type Room = 'wide' | 'flat' | 'scroll';

/**
 * How the cards fit: in a wide fan, in a flat one, or not even with only a
 * sliver of each showing, so that they scroll.
 */
function useRoom(hand: RefObject<HTMLElement | null>, count: number): Room {
  const [room, setRoom] = useState<Room>('flat');
  useLayoutEffect(() => {
    const element = hand.current;
    if (element === null) return;
    const measure = () => {
      const card = element.querySelector('button')?.offsetWidth ?? 0;
      const step = card / CARD;
      const pitch = Math.max(step * (CARD - 4), 44);
      const row = (each: number, lean: number) =>
        (count - 1) * each + card + lean * step * 2;
      const { clientWidth } = element;
      setRoom(
        row(SLIVER, FLAT_LEAN) > clientWidth + 1
          ? 'scroll'
          : row(pitch, WIDE_LEAN) > clientWidth + 1
            ? 'flat'
            : 'wide',
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hand, count]);
  return room;
}

/**
 * The player's cards, fanned. They overlap as much as it takes to fit, and
 * scroll sideways once that is not enough. Under the mouse they pop up one by one. Tap a
 * card to lift it and tap again (or drag it up) to play it. With a keyboard, the arrow keys move between cards and
 * Enter or Space plays the one in focus.
 */
export function Hand({
  label,
  cards,
  onPlay,
  disabled = false,
  dealFrom,
  flies = true,
  lifted: decided,
  onLift,
  onDrop,
}: HandProps) {
  const hand = useRef<HTMLFieldSetElement>(null);
  const room = useRoom(hand, cards.length);
  const scrolls = room === 'scroll';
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
  const [own, setOwn] = useState<string | null>(null);
  const lifted = decided === undefined ? own : decided;
  const isUp = (id: string) =>
    typeof lifted === 'string' ? lifted === id : (lifted?.includes(id) ?? false);
  const [peeked, setPeeked] = useState<number | null>(null);
  const lift = (id: string | null) => {
    setOwn(id);
    onLift?.(id);
  };
  /**
   * The press that a tap or a drag begins with, until it turns out to be a tap.
   * How far it went tells the two apart, not whether Motion has reported a
   * drag: that comes a frame later, which can be after the click.
   */
  const press = useRef<{ x: number; y: number; lifted: boolean } | null>(null);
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
  // Where the game shows what is lifted, any card may be lifted to look at it.
  const reachable = (card: HandCard | undefined) =>
    onLift === undefined ? playable(card) : card !== undefined && !disabled;
  // The one card Tab lands on: the last focused, or else the first that can be played.
  const tabbable = reachable(cards[focus])
    ? focus
    : cards.findIndex((card) => reachable(card));

  const play = (card: HandCard | undefined) => {
    if (!playable(card) || card === undefined) return;
    setOwn(null);
    returnFocus.current = true;
    onPlay(card.id);
  };

  /** Plays a card that is up, or puts it down again if it can't be played. */
  const chooseAgain = (card: HandCard) => {
    if (playable(card)) play(card);
    else lift(null);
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
      if (reachable(cards[next])) {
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
      const card = cards[index];
      if (card === undefined || !reachable(card)) return;
      if (playable(card) || isUp(card.id)) chooseAgain(card);
      else lift(card.id);
    }
  };

  /**
   * The card whose own part of the row the mouse is on. Which card it touches
   * would not do: the one that popped up covers the next, so moving along the
   * hand would skip it.
   */
  const peek = ({ pointerType, buttons: held, clientX, currentTarget }: PointerEvent) => {
    if (pointerType !== 'mouse' || held !== 0) return;
    const places = currentTarget.querySelectorAll('[data-place]');
    const at = [...places].findLastIndex(
      (place) => place.getBoundingClientRect().left <= clientX,
    );
    setPeeked(at === -1 ? null : at);
  };

  const middle = (cards.length - 1) / 2;
  const gaps = Math.max(1, cards.length - 1);
  const fan = Math.min(FAN, (room === 'wide' ? WIDE_FAN : FLAT_FAN) / gaps);
  // Asks for the room a wide fan leans into, and is the first to give way.
  const lean =
    FAN * gaps > FLAT_FAN ? (
      <span
        aria-hidden="true"
        className="shrink-[1000]"
        style={{ width: `calc(var(--og-step) * ${WIDE_LEAN - FLAT_LEAN})` }}
      />
    ) : null;
  return (
    <fieldset
      ref={hand}
      aria-label={label}
      disabled={disabled}
      onPointerMove={peek}
      onPointerLeave={() => setPeeked(null)}
      style={{ paddingInline: `calc(var(--og-step) * ${FLAT_LEAN})` }}
      className={[
        'm-0 flex min-w-0 max-w-full items-end border-0 pb-2',
        // What scrolls is also clipped, so leave room for a lifted card.
        scrolls
          ? 'justify-start overflow-x-auto overscroll-x-contain pt-5 [scrollbar-width:none]'
          : 'justify-center pt-0',
      ].join(' ')}
    >
      {lean}
      {cards.map((card, index) => (
        <Dealt
          key={card.id}
          id={card.id}
          order={Math.max(0, held.fresh.indexOf(card.id))}
          tilt={(index - middle) * fan}
          last={index === cards.length - 1}
          lifted={isUp(card.id)}
          peeked={peeked === index}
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
            disabled={!reachable(card)}
            {...(reachable(card) && !playable(card)
              ? { 'aria-disabled': true, className: 'brightness-[0.78]' }
              : {})}
            selected={isUp(card.id)}
            tabIndex={index === tabbable ? 0 : -1}
            tilt={(index - middle) * fan}
            onFocus={() => setFocus(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
            onPointerDown={({ clientX, clientY }) => {
              press.current = { x: clientX, y: clientY, lifted: isUp(card.id) };
            }}
            onClick={({ clientX, clientY, detail }) => {
              // A screen reader clicks without a press.
              const from = detail === 0 ? null : press.current;
              if (from && Math.hypot(clientX - from.x, clientY - from.y) > TAP_SLIP)
                return;
              press.current = null;
              // A slip may have lifted the card already; what counts is how the tap found it.
              if (from?.lifted ?? isUp(card.id)) chooseAgain(card);
              else lift(card.id);
            }}
            // Where the hand scrolls, a finger moves the hand.
            drag={!playable(card) || scrolls ? false : onDrop === undefined ? 'y' : true}
            {...(onDrop === undefined
              ? { dragConstraints: { top: 0, bottom: 0 }, dragElastic: 0.6 }
              : {})}
            dragSnapToOrigin
            onDragStart={() => {
              if (press.current !== null && onDrop !== undefined) lift(card.id);
            }}
            onDragEnd={(_event, info) => {
              if (Math.hypot(info.offset.x, info.offset.y) <= TAP_SLIP) return;
              if (onDrop !== undefined) {
                const { x, y } = info.point;
                onDrop(card.id, { x: x - window.scrollX, y: y - window.scrollY });
              } else if (info.offset.y < -PLAY_DISTANCE) {
                play(card);
              }
            }}
          />
        </Dealt>
      ))}
      {lean}
    </fieldset>
  );
}
