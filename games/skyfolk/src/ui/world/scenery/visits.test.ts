import { describe, expect, it } from 'vitest';

import { firstFlight } from '../../../first-flight';
import { ISLAND } from '../../../land';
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

const posts = [
  ...ISLAND.hexes.map((_, hex) => gardenAt(hex)),
  ...firstFlight.harbours.map(({ edge }) => harbourAt(edge)),
];
const SIDES = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
const ROOMS: Room[] = ['wide', 'narrow', 'upright'];
const lookFrom = (around: number, down: number): Look => ({
  x: Math.sin(around) * Math.sin(down) * 17,
  y: Math.cos(down) * 17,
  z: Math.cos(around) * Math.sin(down) * 17,
});
const MOMENTS = Array.from({ length: 101 }, (_, i) => i / 100);
const ALL: Record<string, (course: Course, passed: number) => Way[]> = {
  whale: (course, passed) => [whaleAt(course, passed)],
  liners: (course, passed) => [0, 1, 2].map((i) => linerAt(course, passed, i)),
  birds: (course, passed) => [0, 9, 17].map((i) => birdAt(course, passed, i)),
};

describe.each(ROOMS)('in a %s window, from any side', (room) => {
  it.each(Object.entries(ALL))('the %s keep clear of the island', (_, ways) => {
    for (const around of SIDES) {
      const course = setOut(lookFrom(around, 0.78), posts, room);
      for (const passed of MOMENTS)
        for (const { x, y, z } of ways(course, passed)) {
          // What is further down passes below everything.
          if (y < -2.5) continue;
          for (const post of posts)
            expect(Math.hypot(post.x - x, post.z - z)).toBeGreaterThan(1);
        }
    }
  });

  it.each(Object.entries(ALL))('the %s never cross the picture of it', (_, ways) => {
    for (const around of SIDES) {
      const course = setOut(lookFrom(around, 0.78), posts, room);
      for (const turned of SIDES)
        for (const down of [0.64, 0.78, 1.1, 1.25, 1.36]) {
          const look = lookFrom(around + turned, down);
          for (const passed of MOMENTS)
            for (const { x, y, z } of ways(course, passed)) {
              const height = y - dipFrom(look, x, z);
              const k = look.y / (look.y - height);
              // Behind the ground of the island there is nothing to cross.
              if (k <= 1) continue;
              const [gx, gz] = [look.x + (x - look.x) * k, look.z + (z - look.z) * k];
              expect(Math.hypot(gx, gz)).toBeGreaterThan(4.4);
            }
        }
    }
  });
});
