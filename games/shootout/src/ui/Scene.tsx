import type { PlayerId } from '@mh-tabletop/platform';
import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { useEffect, useRef, useState } from 'react';

import { back } from '../art';
import { SHOW_TIME } from '../pace';
import type { CardId, ShootoutView } from '../types';
import { Arrival } from './Arrival';
import { arc, type Place } from './arc';
import { CardFace } from './CardFace';
import { useLeaving } from './Focus';
import { CARD_RATIO } from './layout';
import { Moment } from './Moment';
import { elementAt, sceneBox } from './places';
import { RoleCard } from './RoleCard';
import s from './scene.module.css';
import {
  type Act,
  type Cue,
  FLIGHT_TIME,
  isHeldUp,
  newSince,
  opening,
  type Spot,
  script,
} from './script';
import { useMomentSound, usePiano, useSceneSound, useSoundFiles } from './sound/play';
import { useOnce } from './use-once';

interface Played {
  number: number;
  cues: Cue[];
}

/** How many earlier scenes may still be going on. */
const PAST = 3;

const arrives = ({ cues }: Played) => cues.some(({ act }) => act.do === 'arrive');

/** The latest of `past` scenes, and the one with the last event: that takes long to read. */
const stillOn = (past: readonly Played[]): Played[] => {
  const arrival = past.find(arrives);
  return past.filter((scene, i) => i < PAST || scene === arrival);
};

/** Where cards lay when a scene began. */
type Lay = Pick<ShootoutView, 'discard' | 'people'>;

/**
 * Follows the log, and has something to play whenever it grows. The table
 * shows how things are, but for cards that are still to move: `arriving` are
 * those on their way to where they lie, `inFrontOf` someone also has those that
 * wait there for their turn to leave, and `pile` is the card on top of the
 * discards so far. What happened to people in `past` scenes plays on
 * beside the new one.
 */
export function useScene(view: ShootoutView) {
  const calm = useReducedMotionSafe();
  const newest = view.log.at(-1)?.id ?? 0;
  // Without movement, what is there to be read is still held up.
  const readable: readonly Act['do'][] = ['show', 'role', 'arrive'];
  const played = (cues: Cue[]) =>
    calm ? cues.filter(({ act }) => readable.includes(act.do)) : cues;
  // What is heard is never calmed: only what moves is.
  const [scene, setScene] = useState<
    Played & {
      heard: Cue[];
      before: Lay;
      now: Lay;
      lifted: CardId[];
      landed: CardId[];
      past: Played[];
    }
  >(() => {
    const heard = opening(view);
    const still = { before: view, now: view, lifted: [], landed: [], past: [] };
    return { number: newest, heard, cues: played(heard), ...still };
  });
  if (newest !== scene.number) {
    const heard = script(newSince(view.log, scene.number), view);
    setScene({
      number: newest,
      heard,
      cues: played(heard),
      before: scene.now,
      now: view,
      lifted: [],
      landed: [],
      past: stillOn([{ number: scene.number, cues: scene.cues }, ...scene.past]),
    });
  }
  useSoundFiles();
  useSceneSound(scene.heard);
  useMomentSound(view, scene.heard);
  usePiano(view.won === null);
  const arriving = new Set(
    scene.cues.flatMap(({ act }) =>
      !calm &&
      (act.do === 'fly' || act.do === 'show') &&
      act.card !== null &&
      !scene.landed.includes(act.card)
        ? [act.card]
        : [],
    ),
  );
  const discarded = scene.cues.flatMap(({ act }) =>
    (act.do === 'fly' || act.do === 'show') && act.to === 'discard' && act.card !== null
      ? [act.card]
      : [],
  );
  const pile = discarded.some((card) => arriving.has(card))
    ? (discarded.findLast((card) => scene.landed.includes(card)) ?? scene.before.discard)
    : view.discard;
  const inFrontOf = (who: PlayerId) => {
    const now = view.people[who]?.table ?? [];
    const waiting = scene.cues.flatMap(({ at, act }) =>
      at > 0 &&
      act.do === 'fly' &&
      act.card !== null &&
      typeof act.from === 'object' &&
      'table' in act.from &&
      act.from.table === who &&
      !scene.lifted.includes(act.card)
        ? [act.card]
        : [],
    );
    if (waiting.length === 0) return { laid: now, arriving };
    const before = scene.before.people[who]?.table ?? [];
    return {
      laid: [
        ...before.filter((card) => now.includes(card) || waiting.includes(card)),
        ...now.filter((card) => !before.includes(card)),
      ],
      arriving: new Set([...arriving].filter((card) => !waiting.includes(card))),
    };
  };
  const lift = (card: CardId) =>
    setScene((now) => ({ ...now, lifted: [...now.lifted, card] }));
  const land = (card: CardId) =>
    setScene((now) => ({ ...now, landed: [...now.landed, card] }));
  const { number, cues, past } = scene;
  return { number, cues, past, pile, inFrontOf, lift, land };
}

/** Whether a card or an event is held up in a scene. */
export const holdsUp = ({ cues }: { cues: readonly Cue[] }) =>
  cues.some(({ act }) => isHeldUp(act));

const middleOf = ({ left, top, width, height }: DOMRect): Place => ({
  x: left + width / 2,
  y: top + height / 2,
  width,
});

/** The scene over the table: nothing in it can be pressed, or is read out. */
export function Scene({
  cues,
  past = false,
  covered = false,
  you,
  width,
  lift,
  land,
}: {
  cues: readonly Cue[];
  /** A later scene has begun: cards that fly are where they belong by now. */
  past?: boolean;
  /** Something else is held up since. */
  covered?: boolean;
  you: PlayerId | null;
  /** How wide a card on the piles is. */
  width: number;
  /** A card leaves the place it lay in. */
  lift(card: CardId): void;
  land(card: CardId): void;
}) {
  return (
    <div data-scene className={s.scene} aria-hidden="true">
      {cues.map(({ at, act }, i) => {
        // A scene is written once and never changes, so a cue's place in it tells it apart.
        const key = i;
        const shared = { at, you, width, turn: i };
        if (act.do === 'role') return <RoleCard key={key} at={at} act={act} />;
        if (act.do === 'arrive') return <Arrival key={key} at={at} event={act.event} />;
        if (act.do !== 'fly' && act.do !== 'show') {
          return <Moment key={key} act={act} at={at} you={you} turn={i} />;
        }
        if (act.do === 'fly' ? past : covered) return null;
        return act.do === 'fly' ? (
          <Flight key={key} {...shared} act={act} lift={lift} land={land} />
        ) : (
          <HeldUp key={key} {...shared} act={act} land={land} />
        );
      })}
    </div>
  );
}

interface Carried<A extends Act['do']> {
  act: Extract<Act, { do: A }>;
  at: number;
  you: PlayerId | null;
  width: number;
  turn: number;
}

/** How large a card looks where it is held, beside one on the piles. */
const IN_HAND = 0.6;

/** Places on the stage, for a card `width` wide that is drawn at its top left. */
function useSpots({ you, width }: Pick<Carried<'fly'>, 'you' | 'width'>) {
  const leaving = useLeaving();
  const centre = (spot: Spot, card: CardId | null): Place | null => {
    const own = typeof spot === 'object' && 'hand' in spot && spot.hand === you;
    const left = leaving.current;
    if (own && left !== null && left.card === card) return middleOf(left.box);
    const element = elementAt(spot, card, you);
    if (element === null) return null;
    const place = middleOf(element.getBoundingClientRect());
    const held = typeof spot === 'object' && ('hand' in spot || place.width > width * 2);
    return held ? { ...place, width: width * IN_HAND } : place;
  };
  /** Where to move the card so that its middle is at a place, and as large as what is there. */
  const transform = ({ x, y, width: size }: Place, turned = 0) => {
    const { left = 0, top = 0 } = sceneBox()?.getBoundingClientRect() ?? {};
    const to = `${x - left - width / 2}px, ${y - top - (width * CARD_RATIO) / 2}px`;
    return `translate(${to}) rotate(${turned}deg) scale(${size / width})`;
  };
  return { centre, transform };
}

const isHand = (spot: Spot) => typeof spot === 'object' && 'hand' in spot;

/** A card on its way from one place to another. */
function Flight({
  act: { card, from, to },
  at,
  lift,
  land,
  turn,
  ...where
}: Carried<'fly'> & { lift(card: CardId): void; land(card: CardId): void }) {
  const ghost = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  const { centre, transform } = useSpots(where);
  useOnce(
    () => {
      const [start, end] = [centre(from, card), centre(to, card)];
      if (start === null || end === null || ghost.current === null) return null;
      const path = arc(start, end, turn % 2 === 0 ? -9 : 11);
      // In someone's hand it vanishes: nobody sees which one it is there.
      const seen = (offset: number) =>
        Math.min(1, offset / 0.12, isHand(to) ? (1 - offset) / 0.18 : 1);
      return ghost.current.animate(
        path.map(({ offset, turned, ...place }) => ({
          offset,
          transform: transform(place, turned),
          opacity: seen(offset),
        })),
        { duration: FLIGHT_TIME, delay: at, fill: 'both' },
      );
    },
    () => {
      setLanded(true);
      if (card !== null) land(card);
    },
  );
  const lifting = useRef(lift);
  useEffect(() => {
    if (card === null || at === 0) return;
    const leaves = setTimeout(() => lifting.current(card), at);
    return () => clearTimeout(leaves);
  }, [card, at]);
  if (landed) return null;
  return (
    <div ref={ghost} className={s.card} style={sized(where.width)}>
      {card === null ? (
        <img src={back} alt="" className={s.back} />
      ) : (
        <CardFace card={card} />
      )}
    </div>
  );
}

const sized = (width: number) => ({ width, height: width * CARD_RATIO });

/** How long a card that is held up takes to turn over, and to go where it belongs, in ms. */
const TURNS = 230;
const LEAVES = 210;

/** How wide a card is when it is held up, in px. */
const heldUpWidth = (pile: number) => Math.min(190, Math.max(112, pile * 1.9));

/** A card from the deck, held up in the middle for everyone to see. */
function HeldUp({
  act: { card, to },
  at,
  land,
  turn: _,
  ...where
}: Carried<'show'> & { land(card: CardId): void }) {
  const calm = useReducedMotionSafe();
  const ghost = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  const width = heldUpWidth(where.width);
  const { centre, transform } = useSpots({ ...where, width });
  useOnce(
    () => {
      const [deck, end] = [centre('deck', null), centre(to, card)];
      const pile = centre('discard', null);
      if (deck === null || end === null || pile === null || ghost.current === null) {
        return null;
      }
      const middle = { x: (deck.x + pile.x) / 2, y: deck.y, width };
      const held = { transform: `${transform(middle)} rotateY(0deg)`, opacity: 1 };
      const still = [{ ...held }, { ...held }];
      const moving = [
        { transform: `${transform(deck)} rotateY(90deg)`, opacity: 1 },
        { ...held, offset: TURNS / SHOW_TIME, easing: 'linear' },
        { ...held, offset: 1 - LEAVES / SHOW_TIME, easing: 'ease-in' },
        {
          transform: `${transform(end)} rotateY(0deg)`,
          opacity: isHand(to) ? 0 : 1,
        },
      ];
      return ghost.current.animate(calm ? still : moving, {
        duration: SHOW_TIME,
        delay: at,
        easing: 'ease-out',
        fill: 'forwards',
      });
    },
    () => {
      setLanded(true);
      land(card);
    },
  );
  if (landed) return null;
  return (
    <div ref={ghost} className={`${s.card} ${s.waiting}`} style={sized(width)}>
      <CardFace card={card} />
    </div>
  );
}
