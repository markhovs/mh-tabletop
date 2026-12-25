/**
 * What lies and passes far away. Near the island there is only water that falls
 * from it: all the rest is in the distance, in and behind the clouds.
 */
import {
  DoubleSide,
  Group,
  InstancedMesh,
  type Material,
  Mesh,
  Vector2,
  type Vector3,
} from 'three';

import { type Land, SMALL } from '../../../land';
import type { Harbour } from '../../../types';
import type { Materials, Tides } from '../materials';
import { gardenAt, harbourAt, type Spot } from '../places';
import { makeBirds } from './birds';
import { type Course, dipFrom, type Look, type Room, setOut } from './courses';
import { makeFalls } from './falls';
import { makeLands } from './lands';
import { makeLiners } from './liners';
import { makeSky } from './sky';
import { type Veil, veiled } from './veil';
import { setsOut, type Visitor, visitAt } from './visits';
import { makeWaters } from './water';
import { makeSkin, makeWhale } from './whale';

/** Windows this much wider than high have more room beside the island. */
const WIDE = 1.55;
/** How many islands there are, and puffs of mist, on the screen of a phone, a tablet and a PC. */
const AMOUNTS = {
  small: { lands: 6, puffs: 6 },
  middle: { lands: 8, puffs: 12 },
  large: { lands: 10, puffs: 12 },
} as const;

/** An eye lower than this may be in the way of whoever passes. */
const CLOSE = 4;

const amountFor = (width: number, height: number) => {
  const [short, long] = [Math.min(width, height), Math.max(width, height)];
  if (short < 520) return AMOUNTS.small;
  return long < 1300 || short < 640 ? AMOUNTS.middle : AMOUNTS.large;
};

/** Where someone looks from. */
interface View {
  camera: { position: Vector3 };
  controls: { target: Vector3 };
  /** The side of the island that is in front. */
  side: number;
}

export interface SceneryOptions {
  tides: Tides;
  materials: Materials;
  clouds: { picture: Veil['uC']; uniforms: { uFar: Veil['uHaze'] } };
  eye: View;
}

export class Scenery {
  readonly group = new Group();
  readonly #materials: Materials;
  readonly #eye: View;
  readonly #veil: Veil;
  readonly #waters: ReturnType<typeof makeWaters>;
  readonly #lands: ReturnType<typeof makeLands>;
  readonly #whale: ReturnType<typeof makeWhale>;
  readonly #liners: ReturnType<typeof makeLiners>;
  readonly #birds: ReturnType<typeof makeBirds>;
  readonly #sky: ReturnType<typeof makeSky>;
  /** Materials made only for this. */
  readonly #own: Material[];
  #falls: Group | null = null;
  #land: Land = SMALL;
  #harbours: readonly Harbour[] = [];
  #posts: Spot[] = [];
  #room: Room = 'wide';
  #around = 0;
  #amount: (typeof AMOUNTS)[keyof typeof AMOUNTS] = AMOUNTS.small;

  /** Who passes now. */
  passing: Visitor | null = null;
  /** The visit that is on its way, or was. */
  #turn: number | null = null;
  #course: Course | null = null;
  /** How low each visitor passes: the three liners, and the whale. */
  readonly #dips = [0, 0, 0, 0];

  constructor({ tides, materials, clouds, eye }: SceneryOptions) {
    this.#materials = materials;
    this.#eye = eye;
    this.#veil = {
      uC: clouds.picture,
      uScr: { value: new Vector2(1, 1) },
      uHaze: clouds.uniforms.uFar,
    };
    const far = {
      ...materials,
      land: veiled(materials.land, this.#veil),
      leaf: veiled(materials.leaf, this.#veil),
      piece: veiled(materials.piece, this.#veil),
      crystal: veiled(materials.crystal, this.#veil),
      silk: veiled(materials.silk, this.#veil),
      wing: veiled(materials.wing, this.#veil),
    };
    // Fins and propellers are seen from both sides.
    far.silk.side = DoubleSide;
    far.land.side = DoubleSide;
    const bare = makeSkin(tides);
    const skin = veiled(bare, this.#veil);
    this.#waters = makeWaters(tides, this.#veil);
    this.#lands = makeLands(far, this.#waters);
    this.#whale = makeWhale(skin);
    this.#liners = makeLiners(far);
    this.#birds = makeBirds(far);
    this.#sky = makeSky(tides);
    this.#own = [
      far.land,
      far.leaf,
      far.piece,
      far.crystal,
      far.silk,
      far.wing,
      bare,
      skin,
      this.#sky.material,
      ...Object.values(this.#waters),
    ];
    this.group.add(this.#sky, this.#lands.group);
    for (const { group } of [this.#whale, this.#liners, this.#birds]) {
      group.visible = false;
      this.group.add(group);
    }
  }

  /** Another island was raised. */
  lay(land: Land, harbours: readonly Harbour[]) {
    this.#land = land;
    this.#harbours = harbours;
    this.#posts = [
      ...land.hexes.map((_, hex) => gardenAt(land, hex)),
      ...harbours.map(({ edge }) => harbourAt(land, edge)),
    ];
    this.#pour();
  }

  /** The window has this size, and its picture this many pixels. */
  fit(width: number, height: number, pixels: Vector2) {
    this.#veil.uScr.value.copy(pixels);
    const amount = amountFor(width, height);
    const upright = width < height;
    this.#room = upright ? 'upright' : width / height > WIDE ? 'wide' : 'narrow';
    const { side } = this.#eye;
    if (amount === this.#amount && side === this.#around) return;
    this.#amount = amount;
    this.#around = side;
    this.#lands.place(side, amount.lands);
    this.#pour();
  }

  readonly tick = (seconds: number) => this.#lands.float(seconds);

  /** Lets visitors pass by, `passed` seconds after the last time. */
  visit(seconds: number, passed: number) {
    const visit = visitAt(Date.now());
    const { camera, controls } = this.#eye;
    const look: Look = {
      x: camera.position.x - controls.target.x,
      y: camera.position.y,
      z: camera.position.z - controls.target.z,
    };
    if (visit !== null && visit.turn !== this.#turn) {
      this.#turn = visit.turn;
      const { x, y, z } = camera.position;
      // Whoever is close to the coast has them pass further out.
      const posts = y < CLOSE ? [...this.#posts, { x, z }] : this.#posts;
      this.#course = setsOut(visit) ? setOut(look, posts, this.#room) : null;
      this.#dips.fill(0);
    }
    if (visit === null) this.#course = null;
    const course = this.#course;
    const who = course === null ? null : (visit?.who ?? null);
    this.passing = who;
    this.#whale.group.visible = who === 'whale';
    this.#liners.group.visible = who === 'liners';
    this.#birds.group.visible = who === 'birds';
    if (course === null || visit === null) return;

    const dip = (which: number, x: number, z: number) => {
      const before = this.#dips[which] ?? 0;
      const now = before + (dipFrom(look, x, z) - before) * Math.min(1, passed * 1.6);
      this.#dips[which] = now;
      return now;
    };
    if (who === 'whale')
      this.#whale.swim(course, visit.passed, seconds, (x, z) => dip(3, x, z));
    else if (who === 'liners') this.#liners.fly(course, visit.passed, seconds, dip);
    else this.#birds.fly(course, visit.passed, seconds);
  }

  dispose() {
    this.group.removeFromParent();
    letGo(this.group);
    for (const material of this.#own) material.dispose();
  }

  /** Water falls where this island has no harbour, on the side you look from. */
  #pour() {
    if (this.#harbours.length === 0) return;
    if (this.#falls !== null) {
      this.#falls.removeFromParent();
      letGo(this.#falls);
    }
    this.#falls = makeFalls(
      this.#land,
      this.#harbours,
      this.#around,
      this.#amount.puffs,
      this.#materials,
      this.#waters,
    );
    this.group.add(this.#falls);
  }
}

function letGo(group: Group) {
  group.traverse((part) => {
    if (part instanceof Mesh) part.geometry.dispose();
    if (part instanceof InstancedMesh) part.dispose();
  });
}
