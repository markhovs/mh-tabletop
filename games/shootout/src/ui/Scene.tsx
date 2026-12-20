import type { PlayerId } from '@mh-tabletop/platform';
import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { useLayoutEffect, useRef, useState } from 'react';

import { back } from '../art';
import { shouts } from '../content/signs';
import type { CardId, ShootoutView } from '../types';
import { CardFace } from './CardFace';
import { useLeaving } from './Focus';
import { CARD_RATIO } from './layout';
import { elementAt, posterOf, sceneBox } from './places';
import s from './scene.module.css';
import {
  type Act,
  type Cue,
  FLIGHT_TIME,
  newSince,
  SHOW_TIME,
  type Spot,
  script,
} from './script';

interface Played {
  number: number;
  cues: Cue[];
}

/** How many earlier scenes may still be going on. */
const PAST = 3;

/**
 * Follows the log, and has something to play whenever it grows. The table
 * always shows how things are; `arriving` are the cards that are still on their
 * way to where they lie. What happened to people in `past` scenes plays on
 * beside the new one.
 */
export function useScene(view: ShootoutView) {
  const calm = useReducedMotionSafe();
  const newest = view.log.at(-1)?.id ?? 0;
  const [scene, setScene] = useState<Played & { landed: CardId[]; past: Played[] }>({
    number: newest,
    cues: [],
    landed: [],
    past: [],
  });
  if (newest !== scene.number) {
    const cues = script(newSince(view.log, scene.number), view.you);
    setScene({
      number: newest,
      // Without movement, a card that everyone should see is still held up.
      cues: calm ? cues.filter(({ act }) => act.do === 'show') : cues,
      landed: [],
      past: [{ number: scene.number, cues: scene.cues }, ...scene.past].slice(0, PAST),
    });
  }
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
  const land = (card: CardId) =>
    setScene((now) => ({ ...now, landed: [...now.landed, card] }));
  return { number: scene.number, cues: scene.cues, past: scene.past, arriving, land };
}

interface Point {
  x: number;
  y: number;
  width: number;
}

const middleOf = ({ left, top, width, height }: DOMRect): Point => ({
  x: left + width / 2,
  y: top + height / 2,
  width,
});

/** Plays something once, as soon as it is on the page, and tidies up after itself. */
function useOnce(play: () => Animation | null, done: () => void) {
  const latest = useRef({ play, done });
  useLayoutEffect(() => {
    const animation = latest.current.play();
    if (animation === null) {
      latest.current.done();
      return;
    }
    animation.onfinish = () => latest.current.done();
    return () => {
      animation.onfinish = null;
      animation.cancel();
    };
  }, []);
}

/** The scene over the table: nothing in it can be pressed, or is read out. */
export function Scene({
  cues,
  past = false,
  you,
  width,
  land,
}: {
  cues: readonly Cue[];
  /** A later scene has begun: cards are where they belong by now. */
  past?: boolean;
  you: PlayerId | null;
  /** How wide a card on the piles is. */
  width: number;
  land(card: CardId): void;
}) {
  return (
    <div data-scene className={s.scene} aria-hidden="true">
      {cues.map(({ at, act }, i) => {
        // A scene is written once and never changes, so a cue's place in it tells it apart.
        const key = i;
        const shared = { at, you, width, turn: i };
        if (act.do !== 'fly' && act.do !== 'show') {
          return <Moment key={key} {...shared} act={act} />;
        }
        if (past) return null;
        return act.do === 'fly' ? (
          <Flight key={key} {...shared} act={act} land={land} />
        ) : (
          <HeldUp key={key} {...shared} act={act} land={land} />
        );
      })}
    </div>
  );
}

interface Performed<A extends Act['do']> {
  act: Extract<Act, { do: A }>;
  at: number;
  you: PlayerId | null;
  width: number;
  turn: number;
}

/** How large a card looks where it is held, beside one on the piles. */
const IN_HAND = 0.6;

/** Places on the stage, for a card `width` wide that is drawn at its top left. */
function useSpots({ you, width }: Pick<Performed<'fly'>, 'you' | 'width'>) {
  const leaving = useLeaving();
  const centre = (spot: Spot, card: CardId | null): Point | null => {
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
  const transform = ({ x, y, width: size }: Point, turned = 0) => {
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
  land,
  turn,
  ...where
}: Performed<'fly'> & { land(card: CardId): void }) {
  const ghost = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  const { centre, transform } = useSpots(where);
  useOnce(
    () => {
      const [start, end] = [centre(from, card), centre(to, card)];
      if (start === null || end === null || ghost.current === null) return null;
      const lean = turn % 2 === 0 ? 9 : -11;
      return ghost.current.animate(
        [
          { transform: transform(start, -lean), opacity: 0 },
          { opacity: 1, offset: 0.12 },
          { opacity: 1, offset: 0.82 },
          {
            transform: transform(end, isHand(to) ? lean : 0),
            opacity: isHand(to) ? 0 : 1,
          },
        ],
        {
          duration: FLIGHT_TIME,
          delay: at,
          easing: 'cubic-bezier(0.3, 0.7, 0.25, 1)',
          fill: 'both',
        },
      );
    },
    () => {
      setLanded(true);
      if (card !== null) land(card);
    },
  );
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

/** How wide a card is when it is held up, in px. */
const heldUpWidth = (pile: number) => Math.min(190, Math.max(112, pile * 1.9));

/** A card from the deck, held up in the middle for everyone to see. */
function HeldUp({
  act: { card, to },
  at,
  land,
  turn: _,
  ...where
}: Performed<'show'> & { land(card: CardId): void }) {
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
        { ...held, offset: 0.24, easing: 'linear' },
        { ...held, offset: 0.78, easing: 'ease-in' },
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

/** A burst, cut like the rest of the pictures. */
function Burst() {
  const points = Array.from({ length: 22 }, (_, i) => {
    const angle = (i * Math.PI) / 11;
    const radius = i % 2 === 0 ? 48 - ((i * 7) % 11) : 24;
    return `${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`;
  }).join(' ');
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      <polygon points={points} fill="#e2a94f" stroke="#21160f" strokeWidth="3" />
      <polygon points={points} fill="#f4e3ba" transform="scale(0.55)" />
    </svg>
  );
}

/** How long a flash and a shout can be seen, in ms. */
const FLASH_TIME = 420;
const SHOUT_TIME = 1400;
/** Half of the widest shout, in px, so that none runs off the table. */
const SHOUT_REACH = 66;

/** What happens to people: a shot, a hit, a dodge. Their posters take part in it. */
function Moment({ act, at, you, turn }: Performed<Exclude<Act['do'], 'fly' | 'show'>>) {
  const mark = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const origin = sceneBox()?.getBoundingClientRect();
    const [first, second] = act.do === 'shoot' ? [act.by, act.at] : [act.who, null];
    const poster = posterOf(first);
    if (origin === undefined || poster === null || mark.current === null) return;
    const playing: Animation[] = [];
    const play = (
      element: Element | null | undefined,
      frames: Keyframe[],
      duration: number,
      more: KeyframeAnimationOptions = {},
    ) => {
      if (element == null) return;
      playing.push(element.animate(frames, { duration, delay: at, ...more }));
    };
    const local = (element: Element) => {
      const { x, y, width } = middleOf(element.getBoundingClientRect());
      return { x: x - origin.left, y: y - origin.top, width };
    };
    const me = local(poster);
    /** The mark of this moment, `size` wide: pops up around a place, stays, and fades. */
    const pop = (x: number, y: number, size: number, duration: number, turned = 0) => {
      const place = `translate(${x - 50}px, ${y - 50}px) rotate(${turned}deg)`;
      const there = { transform: `${place} scale(${size / 100})`, opacity: 1 };
      play(
        mark.current,
        [
          { transform: `${place} scale(${size / 400})`, opacity: 1, easing: 'ease-out' },
          { ...there, offset: Math.min(0.2, 130 / duration) },
          { ...there, offset: 0.7 },
          { transform: `${place} scale(${size / 85})`, opacity: 0 },
        ],
        duration,
      );
    };
    const table = sceneBox()?.parentElement;
    const lamp = table?.querySelector('[data-lamp]');
    const shake = (by: number, duration: number) =>
      play(
        table,
        [0, by, -by, by * 0.6, -by * 0.4, 0].map((x, i) => ({
          translate: `${x}px ${(i % 2) * by * 0.4}px`,
        })),
        duration,
      );
    const bullets = [...poster.querySelectorAll('[data-life]')];
    const lives = bullets.filter((bullet) => bullet.getAttribute('data-life') === 'left');

    switch (act.do) {
      case 'shoot': {
        const target = second === null ? null : posterOf(second);
        const to = target === null ? null : local(target);
        // Shots into the room go this way and that.
        const angle =
          to === null
            ? Math.PI / 2 + ((turn % 3) - 1) * 0.6
            : Math.atan2(to.y - me.y, to.x - me.x);
        const away = { x: Math.cos(angle), y: Math.sin(angle) };
        const muzzle = {
          x: me.x + away.x * me.width * 0.5,
          y: me.y + away.y * me.width * 0.55,
        };
        pop(muzzle.x, muzzle.y, me.width, FLASH_TIME);
        play(
          poster,
          [
            { translate: '0 0' },
            { translate: `${-away.x * 12}px ${-away.y * 12}px`, offset: 0.25 },
            { translate: '0 0' },
          ],
          360,
        );
        play(lamp, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], 480);
        if (to !== null) {
          const length = Math.hypot(to.x - muzzle.x, to.y - muzzle.y);
          const path = `translate(${muzzle.x}px, ${muzzle.y}px) rotate(${angle}rad)`;
          play(
            line.current,
            [
              { transform: `${path} scaleX(0)`, opacity: 1 },
              { transform: `${path} scaleX(${length / 100})`, opacity: 1, offset: 0.5 },
              { transform: `${path} scaleX(${length / 100})`, opacity: 0 },
            ],
            380,
          );
        }
        break;
      }
      case 'dodge':
        pop(
          Math.max(SHOUT_REACH, Math.min(me.x, origin.width - SHOUT_REACH)),
          me.y - me.width * 0.1,
          100,
          SHOUT_TIME,
          -8,
        );
        play(
          poster,
          [
            { translate: '0 0', rotate: '0deg' },
            { translate: `${me.width * 0.22}px 0`, rotate: '7deg', offset: 0.35 },
            { translate: '0 0', rotate: '0deg' },
          ],
          420,
          { easing: 'ease-in-out' },
        );
        break;
      case 'hit':
        pop(me.x, me.y - me.width * 0.2, me.width * 1.1, FLASH_TIME);
        play(
          poster,
          [0, -7, 6, -5, 3, 0].map((x) => ({
            translate: `${x}px 0`,
            rotate: `${x / 2}deg`,
          })),
          340,
        );
        for (const bullet of bullets.slice(lives.length, lives.length + act.lives)) {
          play(
            bullet,
            [
              { color: '#b3301f', scale: 1, translate: '0 0' },
              { color: '#b3301f', scale: 2.2, translate: '0 -60%', offset: 0.35 },
              { scale: 1, translate: '0 0' },
            ],
            620,
            { easing: 'ease-out' },
          );
        }
        break;
      case 'heal':
        play(lives.at(-1), [{ scale: 0 }, { scale: 2, offset: 0.5 }, { scale: 1 }], 460, {
          easing: 'ease-out',
          // Not there before it is gained.
          fill: 'backwards',
        });
        break;
      case 'blast':
        pop(me.x, me.y, me.width * 3.4, 620);
        play(lamp, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0 }], 900);
        shake(10, 480);
        break;
      case 'out':
        play(
          poster,
          [
            { rotate: '0deg', translate: '0 0' },
            { rotate: '-9deg', translate: '0 5%', offset: 0.3 },
            { rotate: '5deg', translate: '0 2%', offset: 0.6 },
            { rotate: '0deg', translate: '0 0' },
          ],
          620,
          { easing: 'ease-out' },
        );
        play(
          poster.querySelector('[data-role]'),
          [
            { scale: 2.6, opacity: 0 },
            { scale: 0.94, opacity: 1, offset: 0.7 },
            { scale: 1 },
          ],
          420,
          { delay: at + 260, easing: 'ease-in', fill: 'backwards' },
        );
        break;
    }
    const aimedAtYou = act.do === 'shoot' && act.at === you && you !== null;
    const hurtsYou = act.do !== 'shoot' && act.who === you && act.do === 'hit';
    const felt = setTimeout(() => {
      if (aimedAtYou) navigator.vibrate?.([30, 40, 30]);
      if (hurtsYou) navigator.vibrate?.(140);
    }, at);
    Promise.allSettled(playing.map((animation) => animation.finished)).then(() =>
      setOver(true),
    );
    return () => clearTimeout(felt);
  }, [act, at, you, turn]);
  if (over) return null;
  return (
    <>
      <div ref={mark} className={act.do === 'dodge' ? s.shout : s.burst}>
        {act.do === 'dodge' ? (
          shouts.dodged
        ) : act.do === 'heal' || act.do === 'out' ? null : (
          <Burst />
        )}
      </div>
      {act.do === 'shoot' ? <div ref={line} className={s.tracer} /> : null}
    </>
  );
}
