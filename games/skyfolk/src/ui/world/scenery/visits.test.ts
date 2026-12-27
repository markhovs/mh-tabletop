import { describe, expect, it } from 'vitest';

import { firstFlight } from '../../../first-flight';
import { landOf } from '../../../maps';
import type { Board } from '../../../types';
import { gardenAt, harbourAt } from '../places';
import {
  birdAt,
  type Course,
  dipFrom,
  type Look,
  linerAt,
  type Room,
  setOut,
  type Way,
  whaleAt,
} from './courses';
import { EVERY, VISITORS, visitAt } from './visits';

describe('who passes by', () => {
  it('is the same for everyone at the same moment', () => {
    expect(visitAt(1_000_000)).toEqual(visitAt(1_000_000));
  });

  it('is one at a time, each in turn, with quiet in between', () => {
    const seen = new Map<number, string>();
    let quiet = 0;
    for (let second = 0; second < EVERY * 6; second++) {
      const visit = visitAt(second * 1_000);
      if (visit === null) {
        quiet++;
        continue;
      }
      expect(visit.passed).toBeGreaterThanOrEqual(0);
      expect(visit.passed).toBeLessThanOrEqual(1);
      seen.set(visit.turn, visit.who);
    }
    expect([...seen.values()]).toEqual([...VISITORS, ...VISITORS]);
    expect(quiet).toBeGreaterThan(EVERY * 3);
  });
});

const postsOf = (board: Board) => {
  const land = landOf(board);
  return [
    ...land.hexes.map((_, hex) => gardenAt(land, hex)),
    ...board.harbours.map(({ edge }) => harbourAt(board, edge)),
  ];
};
const ISLANDS = {
  small: postsOf(firstFlight(4).board),
  large: postsOf(firstFlight(6).board),
};
const SIDES = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
const ROOMS: Room[] = ['wide', 'narrow', 'upright'];
const lookFrom = (around: number, down: number, distance = 17): Look => ({
  x: Math.sin(around) * Math.sin(down) * distance,
  y: Math.cos(down) * distance,
  z: Math.cos(around) * Math.sin(down) * distance,
});
/** Where the eye is moved to, and how close it is: the whole island, and near two of its coasts. */
const VIEWS = [
  { x: 0, z: 0, distance: 17 },
  { x: 0, z: 0, distance: 24 },
  { x: 4.6, z: 0, distance: 6 },
  { x: -2, z: 4.1, distance: 11 },
];
const LOOKS = VIEWS.flatMap((view) =>
  [0.64, 0.78, 1.1, 1.25, 1.36].map((down) => [view, down] as const),
);
const MOMENTS = Array.from({ length: 101 }, (_, i) => i / 100);
const ALL: Record<string, (course: Course, passed: number) => Way[]> = {
  whale: (course, passed) => [whaleAt(course, passed)],
  liners: (course, passed) => [0, 1, 2].map((i) => linerAt(course, passed, i)),
  birds: (course, passed) => [0, 9, 17].map((i) => birdAt(course, passed, i)),
};

describe.each(
  ROOMS.flatMap((room) =>
    (['small', 'large'] as const).map((island) => [room, island] as const),
  ),
)('in a %s window, from any side of the %s island', (room, island) => {
  const posts = ISLANDS[island];

  it.each(Object.entries(ALL))('the %s keep clear of the island', (_, ways) => {
    let nearest = Infinity;
    for (const around of SIDES) {
      const course = setOut(lookFrom(around, 0.78), posts, room);
      for (const passed of MOMENTS)
        for (const { x, y, z } of ways(course, passed)) {
          // What is further down passes below everything.
          if (y < -2.5) continue;
          for (const post of posts)
            nearest = Math.min(nearest, Math.hypot(post.x - x, post.z - z));
        }
    }
    expect(nearest).toBeGreaterThan(1);
  });

  it.each(Object.entries(ALL))('the %s never cross the picture of it', (_, ways) => {
    let nearest = Infinity;
    for (const around of SIDES) {
      const course = setOut(lookFrom(around, 0.78), posts, room);
      for (const turned of SIDES)
        for (const [view, down] of LOOKS) {
          const look = lookFrom(around + turned, down, view.distance);
          for (const passed of MOMENTS)
            for (const { x, y, z } of ways(course, passed)) {
              const height = y - dipFrom(look, x, z);
              const k = look.y / (look.y - height);
              // Behind the ground of the island there is nothing to cross.
              if (k <= 1) continue;
              const [ex, ez] = [view.x + look.x, view.z + look.z];
              const [gx, gz] = [ex + (x - ex) * k, ez + (z - ez) * k];
              nearest = Math.min(nearest, Math.hypot(gx, gz));
            }
        }
    }
    expect(nearest).toBeGreaterThan(4.4);
  });
});
