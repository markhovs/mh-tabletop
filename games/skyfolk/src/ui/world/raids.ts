/** The raiders' fleet and its way, the homes they hold, and where the lines to them land. */
import {
  type BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  type Vector3,
} from 'three';

import { SIDES, type SideId } from '../../content/people';
import { landOf, placeOf, planOf } from '../../maps';
import type { Board } from '../../types';
import { add, type Tick } from './garden';
import type { Materials } from './materials';
import { gardenAt, homeAt, type Spot } from './places';
import { makeRaider } from './raider';
import { at, ball, carve, limb, lump, paint, rod, TAU, vec } from './sculpt';

/** A roost as it is shown: whose it is, and what is left of the raiders there. */
export interface Hold {
  at: number;
  landing: number;
  lairs: number;
  side: SideId;
  /** A home stands at the landing place already. */
  landed: boolean;
}

/** One large ship, and two that follow it: where, and how large. */
const SHIPS = [
  { x: 0.1, y: 0, z: 0, size: 0.86 },
  { x: -0.42, y: 0.06, z: 0.42, size: 0.5 },
  { x: -0.5, y: 0.06, z: -0.42, size: 0.5 },
] as const;
/** How high the fleet flies, and the arrows of its way under it. */
const HIGH = { fleet: 0.3, way: 0.06, stands: 0.1 };
const SIZE = 1.25;
/** How long a torn flag takes to fall, and how far apart the three are. */
const FLAGS = { falls: 900, step: 0.07 };
const [DARK, BONE, CLOTH, FIRE] = ['#33283c', '#d8cbb8', '#e2323c', '#ffb347'];

const outline = (points: readonly (readonly [number, number])[]): ShapeGeometry => {
  const shape = new Shape();
  points.forEach(([x, y], i) => {
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  return new ShapeGeometry(shape);
};
const around = (count: number, radius: number, from = 0) =>
  Array.from({ length: count }, (_, i) => {
    const turn = from + (i * TAU) / count;
    return { x: Math.sin(turn) * radius, z: Math.cos(turn) * radius, turn };
  });

/** Dark rock with teeth and burning eyes, and a ring in the colour of whose home it was. */
const fort = (colour: string): BufferGeometry =>
  carve(
    [
      at(
        paint(lump(ball(0.26, 2), 0.09, 4).scale(1, 0.55, 1), '#3a2d40', 0.16, '#5a4658'),
        0,
        0.07,
      ),
      at(paint(rod(0.2, 0.225, 0.05, 16), colour), 0, 0.16),
      at(paint(lump(rod(0.1, 0.16, 0.24, 7), 0.03, 5), DARK, 0.12, '#594660'), 0, 0.3),
      ...around(8, 0.21).map(({ x, z, turn }) =>
        at(
          paint(rod(0, 0.032, 0.2, 5), BONE),
          x,
          0.25,
          z,
          Math.cos(turn) * 0.35,
          0,
          -Math.sin(turn) * 0.35,
        ),
      ),
      ...around(4, 0.125).map(({ x, z }) => at(paint(ball(0.026, 1), FIRE), x, 0.3, z)),
    ],
    0.6,
  );

/** The pole of a lair, with bone at its top. */
const pole = (): BufferGeometry =>
  carve(
    [
      at(paint(rod(0.01, 0.014, 0.5, 6), '#4a3448'), 0, 0.56),
      at(paint(ball(0.024, 1), BONE), 0, 0.82),
    ],
    0.6,
  );
const rag = (): BufferGeometry =>
  paint(
    outline([
      [0, 0],
      [0.2, -0.02],
      [0.14, -0.08],
      [0.21, -0.13],
      [0.1, -0.16],
      [0, -0.2],
    ]).translate(0, 0.8, 0),
    CLOTH,
  );

/** Where a line lands: a round deck with a ring and a pennant in the colour of its player. */
const deck = (colour: string): BufferGeometry =>
  carve(
    [
      at(paint(rod(0.17, 0.19, 0.035, 18), '#c99a68', 0.12), 0, 0.05),
      at(
        paint(new TorusGeometry(0.155, 0.022, 6, 22).rotateX(Math.PI / 2), colour),
        0,
        0.075,
      ),
      at(paint(rod(0.009, 0.012, 0.46, 6), '#8a5a34'), 0, 0.28),
      at(paint(ball(0.02, 1), '#f0b840'), 0, 0.52),
    ],
    0.6,
  );
const pennant = (colour: string): BufferGeometry =>
  paint(
    outline([
      [0, 0],
      [0.17, -0.055],
      [0, -0.11],
    ]).translate(0, 0.5, 0),
    colour,
  );

interface Fort {
  group: Group;
  flags: Group[];
  lairs: number;
}

/** What the raiders have on a map. */
export class Raids {
  readonly group = new Group();
  readonly #materials: Materials;
  readonly #cloth = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  /** Arrows of light over the clouds: the way that the fleet goes round. */
  readonly #arrows: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
  readonly #fleet = new Group();
  readonly #ticks: Tick[] = [];
  readonly #forts = new Map<number, Fort>();
  readonly #decks = new Map<number, Group>();
  readonly #shapes: BufferGeometry[] = [];
  readonly #lairs: { pole: BufferGeometry; rag: BufferGeometry };
  readonly #board: Board;
  readonly #way: readonly number[];

  constructor(materials: Materials, board: Board) {
    this.#materials = materials;
    this.#board = board;
    const { map } = board;
    this.#way =
      map === undefined
        ? []
        : (planOf(map)?.raids?.route ?? []).map((place) => placeOf(map, place));
    this.#lairs = { pole: this.#keep(pole()), rag: this.#keep(rag()) };
    const arrow = this.#keep(
      outline([
        [-0.2, -0.23],
        [0.22, 0],
        [-0.2, 0.23],
        [-0.07, 0],
      ]).rotateX(-Math.PI / 2),
    );
    this.#way.forEach((hex, i) => {
      const [a, b] = [this.#spot(hex), this.#spot(this.#next(i))];
      const mark = new Mesh(
        arrow,
        new MeshBasicMaterial({
          color: '#ffe9b0',
          transparent: true,
          side: DoubleSide,
          depthWrite: false,
        }),
      );
      mark.position.set((a.x + b.x) / 2, HIGH.way, (a.z + b.z) / 2);
      mark.rotation.y = Math.atan2(a.z - b.z, b.x - a.x);
      // Shown once the fleet is there: it may be gone for good already.
      mark.visible = false;
      this.#arrows.push(mark);
      this.group.add(mark);
    });
    SHIPS.forEach(({ x, y, z, size }, i) => {
      const ship = makeRaider(materials);
      const hold = new Group();
      // The raider is made to look out of the picture; these look ahead.
      ship.group.rotation.y = -2.5;
      hold.add(ship.group);
      hold.position.set(x, y, z);
      hold.scale.setScalar(size);
      this.#fleet.add(hold);
      this.#ticks.push((seconds, passed) => ship.tick(seconds + i * 1.7, passed));
    });
    this.#fleet.visible = false;
    this.group.add(this.#fleet);
  }

  #keep<T extends BufferGeometry>(shape: T): T {
    this.#shapes.push(shape);
    return shape;
  }
  readonly #spot = (hex: number): Spot => gardenAt(landOf(this.#board), hex);
  readonly #next = (i: number): number => this.#way[(i + 1) % this.#way.length] ?? 0;

  /** Everything that is seen of them, so that it all fits the picture. */
  get spots(): Spot[] {
    return this.#way.map(this.#spot);
  }

  /**
   * How the fleet flies from one place of its way to another, from 0 to 1; to the first
   * place it is put, and once every home is free it flies away.
   */
  prowl(from: number | null, to: number | null): (k: number) => void {
    const fleet = this.#fleet;
    if (to === null) {
      const start = fleet.position.clone();
      return (k) => {
        fleet.position.set(start.x + k * 3, start.y + k * k * 5, start.z - k * 3);
        fleet.visible = k < 1;
        for (const arrow of this.#arrows) arrow.visible = k < 1;
      };
    }
    const goal = this.#way.indexOf(to);
    const first = from === null ? goal : this.#way.indexOf(from);
    const steps = (goal - first + this.#way.length) % this.#way.length;
    fleet.visible = true;
    for (const arrow of this.#arrows) arrow.visible = true;
    return (k) => {
      const done = Math.min(steps * k, steps);
      const passed = Math.min(Math.floor(done), Math.max(0, steps - 1));
      const i = (first + passed) % this.#way.length;
      const [a, b] = [this.#spot(this.#way[i] ?? to), this.#spot(this.#next(i))];
      const part = steps === 0 ? 0 : done - passed;
      fleet.position.set(a.x + (b.x - a.x) * part, HIGH.fleet, a.z + (b.z - a.z) * part);
      const turnTo = (one: Spot, other: Spot) =>
        Math.atan2(one.z - other.z, other.x - one.x);
      const before = this.#spot(
        this.#way[(i - 1 + this.#way.length) % this.#way.length] ?? to,
      );
      const [old, now] = [turnTo(before, a), turnTo(a, b)];
      const by = Math.atan2(Math.sin(now - old), Math.cos(now - old));
      fleet.rotation.y = old + by * (steps === 0 ? 1 : Math.min(1, part * 1.6));
    };
  }

  /** Where the fleet is now. */
  get fleet(): Vector3 {
    return this.#fleet.position;
  }

  /**
   * Shows the homes they hold and the places to land. Returns what plays the fall
   * of a flag from 0 to 1, and how long that takes, when they lost a lair.
   */
  hold(all: readonly Hold[]): { lasts: number; go: (k: number) => void } | null {
    const falling: Group[] = [];
    for (const { at: corner, landing, lairs, side, landed } of all) {
      const { colour } = SIDES[side];
      const known = this.#forts.get(corner);
      const one = known ?? this.#build(corner, colour);
      one.group.visible = lairs > 0;
      one.flags.forEach((flag, i) => {
        if (known !== undefined && i >= lairs && i < known.lairs) falling.push(flag);
        else flag.visible = i < lairs;
      });
      one.lairs = lairs;
      const place = this.#decks.get(landing) ?? this.#dock(landing, colour);
      place.visible = !landed;
    }
    if (falling.length === 0) return null;
    return {
      lasts: FLAGS.falls,
      go: (k) => {
        for (const flag of falling) {
          flag.position.y = k * 0.5;
          flag.rotation.z = k * 2.4;
          flag.scale.setScalar(Math.max(0.01, 1 - k));
          flag.visible = k < 1;
        }
      },
    };
  }

  #place(corner: number): Group {
    const group = new Group();
    const { x, z } = homeAt(landOf(this.#board), corner);
    group.position.set(x, HIGH.stands, z);
    group.scale.setScalar(SIZE);
    this.group.add(group);
    return group;
  }

  #build(corner: number, colour: string): Fort {
    const group = this.#place(corner);
    add(group, this.#keep(fort(colour)), this.#materials.piece);
    const flags = around(3, 0.09, 0.5).map(({ x, z }, i) => {
      const flag = new Group();
      const hung = new Group();
      add(hung, this.#lairs.pole, this.#materials.piece);
      add(hung, this.#lairs.rag, this.#cloth, false);
      hung.position.set(x, i * FLAGS.step, z);
      flag.add(hung);
      group.add(flag);
      return flag;
    });
    const made = { group, flags, lairs: 0 };
    this.#forts.set(corner, made);
    return made;
  }

  #dock(corner: number, colour: string): Group {
    const group = this.#place(corner);
    add(group, this.#keep(deck(colour)), this.#materials.piece);
    add(group, this.#keep(pennant(colour)), this.#cloth, false);
    this.#decks.set(corner, group);
    return group;
  }

  tick(seconds: number, passed: number) {
    for (const tick of this.#ticks) tick(seconds, passed);
    this.#arrows.forEach(({ material }, i) => {
      material.opacity = 0.55 + 0.45 * Math.max(0, Math.sin(seconds * 1.6 - i * 0.9));
    });
  }

  dispose() {
    this.group.removeFromParent();
    this.#fleet.traverse((part) => {
      if (part instanceof Mesh) part.geometry.dispose();
    });
    for (const shape of this.#shapes) shape.dispose();
    for (const { material } of this.#arrows) material.dispose();
    this.#cloth.dispose();
  }
}

/** Where the bolts around a stormship begin, and to which side they bend. */
const BOLTS = [
  [-0.34, 0.27, 1],
  [0.32, 0.29, 1],
  [-0.02, 0.33, 1],
  [0.44, -0.1, 1],
  [-0.46, -0.06, -1],
  [0.1, -0.3, -1],
] as const;

/** What makes an airship a stormship: it rides on a dark thundercloud full of lightning. */
export class Charges {
  readonly #cloud: BufferGeometry;
  readonly #bolts: BufferGeometry[];
  readonly #dark = new MeshBasicMaterial({ vertexColors: true });
  readonly #light = new MeshBasicMaterial({ color: '#fff04d' });

  constructor() {
    this.#cloud = carve(
      Array.from({ length: 9 }, (_, i) => {
        const turn = (i * TAU) / 9;
        const puff = ball(0.12 + (i % 3) * 0.018, 2).scale(1, 0.6, 1);
        return at(
          paint(puff, '#2f2a5c', 0.1, '#7a78c8'),
          Math.cos(turn) * 0.36,
          (i % 2) * 0.03,
          Math.sin(turn) * 0.2,
        );
      }),
      3,
    );
    this.#bolts = BOLTS.map(([x, z, side]) =>
      limb(
        [
          vec(x, 0.12, z),
          vec(x + 0.07 * side, 0.02, z),
          vec(x - 0.03 * side, -0.02, z),
          vec(x + 0.05 * side, -0.2, z),
        ],
        0.024,
        0.005,
        '#ffffff',
        4,
        12,
      ),
    );
  }

  /** The cloud under one airship. */
  make(): { group: Group; tick(seconds: number): void } {
    const cloud = new Group();
    cloud.add(new Mesh(this.#cloud, this.#dark));
    const bolts = this.#bolts.map((shape) => new Mesh(shape, this.#light));
    cloud.add(...bolts);
    cloud.position.y = -0.06;
    cloud.scale.setScalar(1.05);
    // The airship sways with all that belongs to it.
    const group = new Group();
    group.add(cloud);
    return {
      group,
      tick(seconds) {
        bolts.forEach((bolt, i) => {
          bolt.visible = Math.sin(seconds * 5 + i * 2.4) > -0.1;
        });
      },
    };
  }

  dispose() {
    for (const shape of [this.#cloud, ...this.#bolts]) shape.dispose();
    this.#dark.dispose();
    this.#light.dispose();
  }
}
