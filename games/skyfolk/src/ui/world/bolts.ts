/** Lightning: bolts from the sky or out of the storm, and the blow the island takes. */
import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Sprite,
  SpriteMaterial,
  type Texture,
  type Vector3,
} from 'three';

import { drawHalo } from './flares';
import { vec } from './sculpt';

/** A bolt this strong comes with branches, and shakes the island. */
const GREAT = 0.5;
/** How many can be seen at once, and of how many pieces one is made at most. */
const MOST = { bolts: 4, pieces: 40 };
const LIGHT = '#dfe4ff';
/** Over all that grows, and over the storm. */
const ORDER = { bolt: 8, glow: 9 };
/** The island floats: how deep a blow pushes it, how soon it calms down, how fast it swings. */
const BLOW = { deep: 0.13, calms: 3.4, swings: 9, lasts: 1.4 };

const UP = vec(0, 1, 0);
const either = (by: number) => (Math.random() - 0.5) * by;

/** One bolt, used again and again: making it anew would hold up the picture. */
class Bolt {
  readonly group = new Group();
  readonly #colour = new Color();
  readonly #light = new MeshBasicMaterial({
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
    fog: false,
  });
  readonly #pieces: InstancedMesh;
  readonly #glow: Sprite;
  #big = 0;
  /** In seconds, or `null` while there is none. */
  #passed: number | null = null;

  constructor(rod: CylinderGeometry, halo: Texture) {
    this.#pieces = new InstancedMesh(rod, this.#light, MOST.pieces);
    this.#pieces.frustumCulled = false;
    this.#pieces.renderOrder = ORDER.bolt;
    this.#glow = new Sprite(
      new SpriteMaterial({
        map: halo,
        color: '#c3c9ff',
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
    );
    this.#glow.renderOrder = ORDER.glow;
    this.group.add(this.#pieces, this.#glow);
  }

  get strikes() {
    return this.#passed !== null;
  }

  strike(from: Vector3, to: Vector3, big: number) {
    const great = big > GREAT;
    let count = 0;
    const line = (a: Vector3, b: Vector3, parts: number, wild: number, wide: number) => {
      const way = Array.from({ length: parts + 1 }, (_, i) => {
        const point = a.clone().lerp(b, i / parts);
        if (i > 0 && i < parts)
          point.add(vec(either(wild), either(wild * 0.3), either(wild)));
        return point;
      });
      way.slice(1).forEach((end, i) => {
        const start = way[i] ?? a;
        const along = end.clone().sub(start);
        const long = along.length();
        const thick = wide * (1 - (0.5 * i) / parts);
        this.#pieces.setMatrixAt(
          count++,
          new Matrix4().compose(
            start.clone().lerp(end, 0.5),
            new Quaternion().setFromUnitVectors(UP, along.normalize()),
            vec(thick, long * 1.04, thick),
          ),
        );
      });
      return way;
    };
    const main = line(from, to, great ? 13 : 7, 0.14 + big * 0.3, 0.01 + big * 0.022);
    const out = 0.5 + big * 1.5;
    for (const i of great ? [3, 5, 7, 9] : [4]) {
      const start = main[i] ?? from;
      const down = -0.35 - Math.random() * big;
      const end = start.clone().add(vec(either(out), down, either(out)));
      line(start, end, 5, 0.12, 0.006 + big * 0.007);
    }
    this.#pieces.count = count;
    this.#pieces.instanceMatrix.needsUpdate = true;
    this.#glow.position.copy(to);
    this.#glow.scale.setScalar(0.6 + big * 1.7);
    this.#big = big;
    this.#passed = 0;
  }

  tick(passed: number) {
    if (this.#passed === null) return;
    const t = this.#passed;
    this.#passed += passed;
    const lasts = 0.2 + this.#big * 0.36;
    if (t >= lasts) {
      this.#passed = null;
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    // It is there, gone for a moment, and there again until it fades.
    const on = t < 0.07 || t > 0.11 ? 1 : 0.1;
    const left = on * (1 - t / lasts);
    this.#light.color.copy(
      this.#colour.set(LIGHT).multiplyScalar((2 + this.#big * 2) * Math.min(1, left * 2)),
    );
    this.#glow.material.opacity = Math.min(1, left * (0.4 + this.#big));
  }

  dispose() {
    this.#pieces.dispose();
    this.#light.dispose();
    this.#glow.material.dispose();
  }
}

export class Bolts {
  readonly group = new Group();
  readonly #halo = drawHalo();
  readonly #rod = new CylinderGeometry(1, 1, 1, 5, 1);
  readonly #bolts = Array.from(
    { length: MOST.bolts },
    () => new Bolt(this.#rod, this.#halo),
  );
  #next = 0;
  #blow = { passed: BLOW.lasts, big: 0 };

  constructor() {
    this.group.add(...this.#bolts.map(({ group }) => group));
    // One is seen far below from the start: the graphics card gets to know how to draw it.
    this.strike(vec(0, -60, 0), vec(0, -61, 0), 0.3);
    for (const { group, strikes } of this.#bolts) group.visible = strikes;
  }

  /** From one point to another; the stronger, from 0 to 1, the wider and the longer. */
  strike(from: Vector3, to: Vector3, big: number) {
    this.#bolts[this.#next]?.strike(from, to, big);
    this.#next = (this.#next + 1) % this.#bolts.length;
    if (big > GREAT) this.#blow = { passed: 0, big };
  }

  /** Goes on by so many seconds; returns how high the island is after the last blow. */
  tick(passed: number): number {
    for (const bolt of this.#bolts) bolt.tick(passed);
    this.#blow.passed += passed;
    const { passed: t, big } = this.#blow;
    if (t >= BLOW.lasts) return 0;
    const swing = Math.sin(Math.min(t * BLOW.swings, Math.PI * 4));
    return -BLOW.deep * big * Math.exp(-t * BLOW.calms) * swing;
  }

  dispose() {
    for (const bolt of this.#bolts) bolt.dispose();
    this.#halo.dispose();
    this.#rod.dispose();
  }
}
