/**
 * The ways of all that passes the island. Each sets out from where someone is
 * looking at that moment, on the side with more room, and then keeps its way
 * through the world however they turn.
 */
import type { Spot } from '../places';

/** From the middle of the picture to the eye. */
export interface Look {
  x: number;
  y: number;
  z: number;
}
/** What the window has room for beside the island; an upright one has it above. */
export type Room = 'wide' | 'narrow' | 'upright';

/** Which side something passes on, and how far out. */
interface Lane {
  side: 1 | -1;
  out: number;
}
export interface Course {
  room: Room;
  /** Which way round the island the eye was when it set out. */
  facing: number;
  /** How far back the liners pass in an upright window. */
  behind: number;
  whale: Lane;
  liners: Lane;
}
/** A place on the way, and where the nose points. */
export interface Way {
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
}

/** How much the liners' way leads outwards as it goes back. */
const SLANT = 0.28;
/** The way of the whale: where its leap is highest, and how far it goes to each side of that. */
const LEAP = { back: 1.6, along: -6, low: -5.9, high: 6.9 };
const ABOVE = { whale: 7.4, liners: 7.1, birds: 7.6 };

export function setOut(look: Look, posts: readonly Spot[], room: Room): Course {
  const facing = Math.atan2(look.x, look.z);
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  const seen = posts.map(({ x, z }) => ({
    across: x * cos - z * sin,
    back: -x * sin - z * cos,
  }));
  /** On the right, as the banners are on the left, unless that needs much more room. */
  const lane = (need: (side: 1 | -1) => number): Lane => {
    const [right, left] = [need(1), need(-1)];
    return right <= left + 0.8 ? { side: 1, out: right } : { side: -1, out: left };
  };
  const wide = room === 'wide';
  return {
    room,
    facing,
    behind: Math.max(ABOVE.liners, Math.max(...seen.map(({ back }) => back)) + 1.6),
    whale: lane(
      (side) =>
        Math.max(
          ...seen
            .filter(({ back }) => Math.abs(back - LEAP.back) < 4.5)
            .map(({ across }) => across * side),
        ) + (wide ? 2.2 : 1.85),
    ),
    liners: lane(
      (side) =>
        Math.max(...seen.map(({ across, back }) => across * side - back * SLANT)) +
        (wide ? 1.45 : 1.25),
    ),
  };
}

/** A place so far to the right and so far behind the island, as seen when it set out. */
function spot({ facing }: Course, across: number, back: number): Spot {
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  return { x: across * cos - back * sin, z: -across * sin - back * cos };
}

/** Out of the clouds, past the island in a long leap, and in again. */
export function whaleAt(course: Course, passed: number): Way {
  const k = passed * 2 - 1;
  const { side, out } = course.whale;
  const upright = course.room === 'upright';
  const [across, along] = upright ? [5.5, 0] : [0, LEAP.along];
  const { x, z } = upright
    ? spot(course, k * across, ABOVE.whale)
    : spot(course, side * out, LEAP.back + k * along);
  return {
    x,
    y: LEAP.low + LEAP.high * (1 - k * k),
    z,
    heading: course.facing + Math.atan2(across, -along),
    pitch: Math.atan2(2 * k * LEAP.high, Math.hypot(across, along)) * 0.8,
  };
}

/** Three liners, one behind the other: how far behind, to the side and below the first. */
const CONVOY = [
  { behind: 0, beside: 0, y: 0 },
  { behind: 3.4, beside: 2.6, y: -0.63 },
  { behind: 6.2, beside: -0.6, y: -0.28 },
] as const;

/** As high as the island, from in front of it to far behind. */
export function linerAt(course: Course, passed: number, which: number): Way {
  const { behind, beside, y } = CONVOY[which] ?? CONVOY[0];
  const { side, out } = course.liners;
  const upright = course.room === 'upright';
  const back = -9 + passed * 22 - behind;
  const { x, z } = upright
    ? spot(course, passed * 26 - 13 - behind, course.behind + beside * 0.5)
    : spot(course, side * (out + back * SLANT + Math.max(0, beside) * 0.2), back);
  return {
    x,
    y: 0.15 + y,
    z,
    heading: course.facing + (upright ? Math.PI / 2 : Math.atan2(side * SLANT, -1)),
    pitch: 0,
  };
}

/** Birds in a wedge, behind the island from right to left. */
export function birdAt(course: Course, passed: number, which: number): Way {
  const rank = Math.ceil(which / 2);
  const beside = (which % 2 === 0 ? -1 : 1) * rank * 0.42;
  const upright = course.room === 'upright';
  const { x, z } = upright
    ? spot(course, 13 - passed * 26 + rank * 0.5, ABOVE.birds + beside)
    : spot(course, 5 - passed * 22 + rank * 0.5, 9.5 - passed * 7 + beside);
  return {
    x,
    y: -1.6 - rank * 0.05,
    z,
    heading: course.facing - Math.PI / 2,
    pitch: 0,
  };
}

const limit = (value: number) => Math.min(1, Math.max(0, value));

/**
 * How much lower something passes for someone who has turned the view and looks
 * from low down, so that it goes below the island and never across it.
 */
export function dipFrom(look: Look, x: number, z: number): number {
  const flat = Math.hypot(look.x, look.z);
  if (flat === 0) return 0;
  const front = (x * look.x + z * look.z) / flat;
  const tilt = flat / Math.max(0.1, look.y);
  return 4.2 * limit((front - 1) / 3) * limit((tilt - 1.1) / 0.8);
}
