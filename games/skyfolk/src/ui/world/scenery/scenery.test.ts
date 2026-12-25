import { Color, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { firstFlight } from '../../../first-flight';
import { SMALL } from '../../../land';
import { makeMaterials } from '../materials';
import { Scenery } from './scenery';
import { EVERY } from './visits';

/** A whale sets out at this moment. */
const WHALE = EVERY * 3_000;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function make(now: number) {
  vi.setSystemTime(now);
  const tides = { time: { value: 0 }, dusk: { value: 0 }, sunk: { value: 0 } };
  const camera = new PerspectiveCamera();
  camera.position.set(2, 12, 12);
  const scenery = new Scenery({
    tides,
    materials: makeMaterials(tides),
    clouds: { picture: { value: null }, uniforms: { uFar: { value: new Color() } } },
    eye: { camera, controls: { target: new Vector3() }, side: 0.2 },
  });
  scenery.fit(1440, 860, new Vector2(1440, 860));
  scenery.lay(SMALL, firstFlight(4).board.harbours);
  return scenery;
}

it('shows a visitor from the moment it sets out until it is gone', () => {
  const scenery = make(WHALE - 1_000);
  scenery.visit(0, 0.016);
  expect(scenery.passing).toBe(null);
  vi.setSystemTime(WHALE + 100);
  scenery.visit(1, 0.016);
  expect(scenery.passing).toBe('whale');
  vi.setSystemTime(WHALE + 60_000);
  scenery.visit(2, 0.016);
  expect(scenery.passing).toBe(null);
});

it('has nobody appear in the middle of their way', () => {
  const arrived = make(WHALE + 9_000);
  arrived.visit(0, 0.016);
  expect(arrived.passing).toBe(null);

  const asleep = make(WHALE - 1_000);
  vi.setSystemTime(WHALE + 9_000);
  asleep.visit(0, 0.016);
  expect(asleep.passing).toBe(null);
});

it('has no visitors where nothing moves', () => {
  const scenery = make(WHALE - 1_000);
  vi.setSystemTime(WHALE + 100);
  scenery.lay(SMALL, firstFlight(4).board.harbours);
  scenery.tick(1);
  expect(scenery.passing).toBe(null);
});
