/** How everything that happens to people moves. Their posters take part in it. */
import type { PlayerId } from '@mh-tabletop/platform';

import type { Place } from './arc';
import { gunOf } from './guns';
import { elementAt, posterOf } from './places';
import type { Act, Performed } from './script';

/** How long a flash, a shout and a bullet hole can be seen, in ms. */
const FLASH_TIME = 420;
const SHOUT_TIME = 1400;
const HOLE_TIME = 2400;
/** Half of the widest shout, in px, so that none runs off the table. */
const SHOUT_REACH = 66;

type Of<D extends Act['do']> = Extract<Act, { do: D }>;

/** Where a moment is played, and with what. */
export interface Stage {
  /** The moment's own marks, by name. */
  marks(name: string): Element[];
  /** Where the scene lies in the window. */
  box: DOMRect;
  you: PlayerId | null;
  /** Its turn in the scene, so that several of a kind differ. */
  turn: number;
  /** Plays some frames on an element, if it is there; `delay` counts from the moment's start. */
  play(
    element: Element | null | undefined,
    frames: Keyframe[],
    duration: number,
    more?: KeyframeAnimationOptions & { delay?: number },
  ): void;
}

/** A direction, as a step of one px. */
const towards = (angle: number) => ({ x: Math.cos(angle), y: Math.sin(angle) });
const angleTo = (from: Place, to: Place) => Math.atan2(to.y - from.y, to.x - from.x);

const placeOf = (element: Element, { box }: Stage) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2 - box.x, y: top + height / 2 - box.y, width, height };
};

/** A mark, `width` wide, pops up around a place, stays, and fades. */
function pop(
  { play, marks }: Stage,
  name: string,
  { x, y, width }: Place,
  duration: number,
  { turned = 0, delay = 0 } = {},
) {
  const place = `translate(${x - 50}px, ${y - 50}px) rotate(${turned}deg)`;
  const there = { transform: `${place} scale(${width / 100})`, opacity: 1 };
  play(
    marks(name)[0],
    [
      { transform: `${place} scale(${width / 400})`, opacity: 1, easing: 'ease-out' },
      { ...there, offset: Math.min(0.2, 130 / duration) },
      { ...there, offset: 0.7 },
      { transform: `${place} scale(${width / 85})`, opacity: 0 },
    ],
    duration,
    { delay },
  );
}

/** A word over the table, kept within its edges. */
function shout(stage: Stage, { x, y, width }: Place, turned: number) {
  const reach = (SHOUT_REACH * width) / 100;
  const inside = Math.max(reach, Math.min(x, stage.box.width - reach));
  pop(stage, 'shout', { x: inside, y, width }, SHOUT_TIME, { turned });
}

/** A bullet's trail: it grows to where the bullet goes, and fades. */
function trail(
  { play }: Stage,
  mark: Element | undefined,
  from: { x: number; y: number },
  angle: number,
  length: number,
  { thick = 4, delay = 0 } = {},
) {
  const path = `translate(${from.x}px, ${from.y}px) rotate(${angle}rad)`;
  const whole = `${path} scale(${length / 100}, ${thick / 4})`;
  play(
    mark,
    [
      { transform: `${path} scale(0, ${thick / 4})`, opacity: 1 },
      { transform: whole, opacity: 1, offset: 0.5 },
      { transform: whole, opacity: 0 },
    ],
    380,
    { delay },
  );
}

/** The lamp flares up. */
const flare = ({ play }: Stage, duration: number) =>
  play(
    document.querySelector('[data-lamp]'),
    [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }],
    duration,
  );

/** The whole table shakes. */
const shake = ({ play }: Stage, by: number, duration: number) =>
  play(
    document.querySelector('[data-table]'),
    [0, by, -by, by * 0.6, -by * 0.4, 0].map((x, i) => ({
      translate: `${x}px ${(i % 2) * by * 0.4}px`,
    })),
    duration,
  );

function shoot(stage: Stage, { by, at, gun }: Of<'shoot'>) {
  const poster = posterOf(by);
  if (poster === null) return;
  const { bullets, gap, spread, trail: thick, flash, kick } = gunOf(gun);
  const me = placeOf(poster, stage);
  const target = at === null ? null : posterOf(at);
  const to = target === null ? null : placeOf(target, stage);
  // Shots into the room go this way and that.
  const angle =
    to === null ? Math.PI / 2 + ((stage.turn % 3) - 1) * 0.6 : angleTo(me, to);
  const away = towards(angle);
  const muzzle = {
    x: me.x + away.x * me.width * 0.5,
    y: me.y + away.y * me.width * 0.55,
  };
  const far = to === null ? me.width * 2.4 : Math.hypot(to.x - muzzle.x, to.y - muzzle.y);
  for (const [i, mark] of stage.marks('trail').entries()) {
    const aside = bullets === 1 ? 0 : (2 * i) / (bullets - 1) - 1;
    trail(stage, mark, muzzle, angle + aside * spread, far, { thick, delay: i * gap });
  }
  pop(stage, 'burst', { ...muzzle, width: me.width * flash }, FLASH_TIME);
  stage.play(
    poster,
    [
      { translate: '0 0' },
      { translate: `${-away.x * kick}px ${-away.y * kick}px`, offset: 0.25 },
      { translate: '0 0' },
    ],
    360,
  );
  flare(stage, 480);
}

function dodge(stage: Stage, { who, by, bare }: Of<'dodge'>) {
  const poster = posterOf(who);
  if (poster === null) return;
  const me = placeOf(poster, stage);
  const shooter = by === null ? null : posterOf(by);
  const angle = shooter === null ? 0 : angleTo(placeOf(shooter, stage), me);
  const along = towards(angle);
  // The bullet goes by on the side towards the middle of the table, where
  // its hole can be seen, and they duck to the other.
  const side = towards(angle + Math.PI / 2);
  const inwards =
    side.x * (stage.box.width / 2 - me.x) + side.y * (stage.box.height / 2 - me.y);
  const aside = inwards >= 0 ? side : { x: -side.x, y: -side.y };
  const margin = me.width * 0.2;
  const within = (at: number, most: number) =>
    Math.max(margin, Math.min(at, most - margin));
  const past = {
    x: within(me.x + aside.x * me.width * 0.34, stage.box.width),
    y: within(me.y + aside.y * me.width * 0.34, stage.box.height),
  };
  if (shooter !== null && !bare) {
    const start = {
      x: past.x - along.x * me.width * 1.3,
      y: past.y - along.y * me.width * 1.3,
    };
    trail(stage, stage.marks('trail')[0], start, angle, me.width * 2.6);
    pop(stage, 'hole', { ...past, width: me.width * 0.3 }, HOLE_TIME, { delay: 300 });
  }
  const duck = me.width * 0.22;
  stage.play(
    poster,
    [
      { translate: '0 0', rotate: '0deg' },
      {
        translate: `${-aside.x * duck}px ${-aside.y * duck}px`,
        rotate: '7deg',
        offset: 0.35,
      },
      { translate: '0 0', rotate: '0deg' },
    ],
    420,
    { easing: 'ease-in-out' },
  );
  shout(stage, { x: me.x, y: me.y - me.width * 0.1, width: 100 }, -8);
}

const livesOf = (poster: Element) => [...poster.querySelectorAll('[data-life]')];
const isLeft = (life: Element) => life.getAttribute('data-life') === 'left';

/** The bullets of lives just lost drop off a poster. */
function dropLives(stage: Stage, poster: Element, lives: number) {
  const gone = livesOf(poster).filter((life) => !isLeft(life));
  for (const life of gone.slice(0, lives)) {
    stage.play(
      life,
      [
        { color: '#b3301f', scale: 1, translate: '0 0' },
        { color: '#b3301f', scale: 2.2, translate: '0 -60%', offset: 0.35 },
        { scale: 1, translate: '0 0' },
      ],
      620,
      { easing: 'ease-out' },
    );
  }
}

function hit(stage: Stage, { who, lives }: Of<'hit'>) {
  const poster = posterOf(who);
  if (poster === null) return;
  const { x, y, width } = placeOf(poster, stage);
  pop(stage, 'burst', { x, y: y - width * 0.2, width: width * 1.1 }, FLASH_TIME);
  stage.play(
    poster,
    [0, -7, 6, -5, 3, 0].map((by) => ({
      translate: `${by}px 0`,
      rotate: `${by / 2}deg`,
    })),
    340,
  );
  dropLives(stage, poster, lives);
}

function spend(stage: Stage, { who }: Of<'spend'>) {
  const poster = posterOf(who);
  if (poster !== null) dropLives(stage, poster, 1);
}

function heal({ play }: Stage, { who }: Of<'heal'>) {
  const poster = posterOf(who);
  if (poster === null) return;
  play(
    livesOf(poster).filter(isLeft).at(-1),
    [{ scale: 0 }, { scale: 2, offset: 0.5 }, { scale: 1 }],
    460,
    // Not there before it is gained.
    { easing: 'ease-out', fill: 'backwards' },
  );
}

function blast(stage: Stage, { who }: Of<'blast'>) {
  const poster = posterOf(who);
  if (poster === null) return;
  const me = placeOf(poster, stage);
  pop(stage, 'burst', { ...me, width: me.width * 3.4 }, 620);
  flare(stage, 900);
  shake(stage, 10, 480);
}

/** Something is stamped on a poster, or pinned to it. It isn't there before. */
const stamp = (
  { play }: Stage,
  element: Element | null | undefined,
  { delay = 0, turned = 0, from = 2.6 } = {},
) =>
  play(
    element,
    [
      { scale: from, opacity: 0, rotate: `${turned}deg` },
      { scale: 0.94, opacity: 1, rotate: '0deg', offset: 0.7 },
      { scale: 1, rotate: '0deg' },
    ],
    420,
    { delay, easing: 'ease-in', fill: 'backwards' },
  );

function out(stage: Stage, { who }: Of<'out'>) {
  const poster = posterOf(who);
  if (poster === null) return;
  stage.play(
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
  stamp(stage, poster.querySelector('[data-role]'), { delay: 260 });
}

/** Two posters lean in on each other, and their duel is called out. */
function duel(stage: Stage, { by, at }: Of<'duel'>) {
  const [one, other] = [posterOf(by), posterOf(at)];
  if (one === null || other === null) return;
  const [a, b] = [placeOf(one, stage), placeOf(other, stage)];
  const { x, y } = towards(angleTo(a, b));
  const lean = (poster: Element, by: number) => {
    const facing = { translate: `${x * by}px ${y * by}px`, scale: 1.09 };
    stage.play(
      poster,
      [
        { translate: '0 0', scale: 1, easing: 'ease-out' },
        { ...facing, offset: 0.2 },
        { ...facing, offset: 0.75, easing: 'ease-in' },
        { translate: '0 0', scale: 1 },
      ],
      1300,
    );
  };
  lean(one, a.width * 0.16);
  lean(other, b.width * -0.16);
  shout(stage, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, width: 135 }, -5);
}

function bars(stage: Stage, { who, how }: Of<'bars'>) {
  const poster = posterOf(who);
  if (poster === null) return;
  const me = placeOf(poster, stage);
  /** The door, moved aside and up by parts of the poster's size. */
  const door = (aside: number, up: number) => {
    const at = `${me.x - 50 + aside * me.width}px, ${me.y - 50 - up * me.height}px`;
    return `translate(${at}) scale(${me.width / 100}, ${me.height / 100})`;
  };
  const closed = { transform: door(0, 0), opacity: 1 };
  const [mark] = stage.marks('bars');
  if (how === 'shut') {
    stage.play(
      mark,
      [
        { transform: door(0, 1), opacity: 0, easing: 'ease-in' },
        { ...closed, offset: 0.2 },
        { ...closed, transform: door(0, 0.05), offset: 0.27 },
        { ...closed, offset: 0.34 },
        { ...closed, offset: 0.85 },
        { ...closed, opacity: 0 },
      ],
      1300,
    );
    stage.play(
      poster,
      [{ translate: '0 0' }, { translate: '0 5px', offset: 0.4 }, { translate: '0 0' }],
      220,
      { delay: 250 },
    );
  } else if (how === 'held') {
    stage.play(
      mark,
      [
        { ...closed, opacity: 0 },
        ...[0, 0.03, -0.03, 0.03, -0.02, 0.01, 0].map((by, i) => ({
          ...closed,
          transform: door(by, 0),
          offset: 0.15 + i * 0.07,
        })),
        { ...closed, offset: 0.85 },
        { ...closed, opacity: 0 },
      ],
      1300,
    );
  } else {
    stage.play(
      mark,
      [
        { ...closed, opacity: 0 },
        { ...closed, offset: 0.2 },
        { ...closed, offset: 0.4, easing: 'ease-in' },
        { transform: door(0, 1), opacity: 0 },
      ],
      900,
    );
  }
}

/** The end of the dynamite's fuse glows, and spits embers. */
function fuse(stage: Stage, { who, card }: Of<'fuse'>) {
  const laid = elementAt({ table: who }, card, stage.you);
  if (laid === null) return;
  const { x, y, width, height } = placeOf(laid, stage);
  const tip = { x: x + width * 0.2, y: y - height * 0.42 };
  const size = Math.max(0.3, width / 110);
  const spot = `translate(${tip.x - 50}px, ${tip.y - 50}px)`;
  const steps = 13;
  stage.play(
    stage.marks('burst')[0],
    Array.from({ length: steps }, (_, i) => ({
      transform: `${spot} rotate(${i * 47}deg) scale(${size * (i % 2 === 0 ? 1.25 : 0.7)})`,
      opacity: i === steps - 1 ? 0 : 1,
    })),
    1300,
  );
  const at = (dx: number, dy: number) => `translate(${tip.x + dx}px, ${tip.y + dy}px)`;
  for (const [i, ember] of stage.marks('ember').entries()) {
    const way = towards(-Math.PI / 2 + (i - 2.5) * 0.42);
    const far = width * (0.45 + (i % 3) * 0.15);
    stage.play(
      ember,
      [
        { transform: at(0, 0), opacity: 1 },
        { transform: at(way.x * far, way.y * far), opacity: 1, offset: 0.6 },
        { transform: at(way.x * far * 1.3, way.y * far * 0.6), opacity: 0 },
      ],
      560,
      { delay: i * 130, easing: 'ease-out' },
    );
  }
}

/** A poster is put up on the wall. It isn't there before. */
const nail = ({ play }: Stage, { who }: Of<'nail'>) =>
  play(
    posterOf(who),
    [
      { scale: 1.4, opacity: 0, rotate: '-7deg', translate: '0 -10%' },
      { scale: 0.97, opacity: 1, rotate: '1.5deg', translate: '0 0', offset: 0.6 },
      { scale: 1, opacity: 1, rotate: '0deg', translate: '0 0' },
    ],
    360,
    { easing: 'ease-in', fill: 'backwards' },
  );

/** Plays one moment on its stage. */
export function perform(act: Performed, stage: Stage): void {
  switch (act.do) {
    case 'shoot':
      shoot(stage, act);
      break;
    case 'dodge':
      dodge(stage, act);
      break;
    case 'hit':
      hit(stage, act);
      break;
    case 'spend':
      spend(stage, act);
      break;
    case 'borrow':
      stamp(stage, posterOf(act.who)?.querySelector('[data-borrowed]'), { turned: -40 });
      break;
    case 'heal':
      heal(stage, act);
      break;
    case 'blast':
      blast(stage, act);
      break;
    case 'out':
      out(stage, act);
      break;
    case 'duel':
      duel(stage, act);
      break;
    case 'bars':
      bars(stage, act);
      break;
    case 'fuse':
      fuse(stage, act);
      break;
    case 'nail':
      nail(stage, act);
      break;
    case 'star':
      stamp(stage, posterOf(act.who)?.querySelector('[data-star]'), {
        turned: -70,
        from: 3.4,
      });
      break;
  }
}
