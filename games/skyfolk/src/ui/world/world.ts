/** The floating island: everything that is drawn in 3D, behind a few plain calls. */
import {
  Group,
  HalfFloatType,
  InstancedMesh,
  Mesh,
  NeutralToneMapping,
  type Object3D,
  PCFShadowMap,
  Scene,
  Sprite,
  Vector2,
  type Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { SideId } from '../../content/people';
import { cornerOf, edgeOf, type Land } from '../../land';
import type { Board, Good, Piece } from '../../types';
import { HITS } from '../storm';
import { Bolts } from './bolts';
import { Clouds } from './clouds';
import { Dice } from './dice';
import { Eye, type Flight, type Frame, type Seen } from './eye';
import { Flares } from './flares';
import { newGroup, type Plot, type Tick } from './garden';
import { cliffs } from './gardens/cliffs';
import { hollow } from './gardens/hollow';
import { meadow } from './gardens/meadow';
import { orchard } from './gardens/orchard';
import { peaks } from './gardens/peaks';
import { terraces } from './gardens/terraces';
import { makeHarbour } from './harbours';
import { numberSign } from './labels';
import { riseLanterns } from './lanterns';
import { Lights } from './light';
import { type Mark, Markers } from './markers';
import { makeMaterials } from './materials';
import { Workshop } from './pieces';
import { bridgeAt, gardenAt, gardenNear, harbourAt, homeAt, type Spot } from './places';
import { Scenery } from './scenery/scenery';
import { honour } from './scenery/whale';
import { chanceFrom, step, TAU, vec } from './sculpt';
import { Sharpness } from './sharpness';
import { makeStorm } from './storm';

/** One place on the island: a home by its corner, a bridge by its edge, a garden by its hex. */
export interface Place {
  what: Piece | 'storm';
  at: number;
}
/** A piece that stands somewhere. */
export interface Standing {
  what: Piece;
  at: number;
  side: SideId;
}
/** What you may choose from now. */
export interface Choice {
  what: Piece | 'storm';
  places: readonly number[];
  /** The first cottages and bridges: the whole island is open, so the marks are smaller. */
  first: boolean;
  side: SideId;
}

/** How a garden fills its tile: full, but a little lower than life, so pieces rise above it. */
const FIT: Record<Good, { wide: number; high: number }> = {
  0: { wide: 0.76, high: 0.66 },
  1: { wide: 0.8, high: 0.66 },
  2: { wide: 0.9, high: 0.82 },
  3: { wide: 0.8, high: 0.66 },
  4: { wide: 0.76, high: 0.78 },
};
const GROWS: Record<Good, (plot: Plot) => void> = {
  0: orchard,
  1: cliffs,
  2: meadow,
  3: terraces,
  4: peaks,
};
/** The storm hangs a little behind the middle, so the number can be read. */
const STORM = { y: 0.02, back: 0.22 };
/** How big the storm is asleep and awake, how high its cloud is, and how dark it gets around it. */
const AWAKE = { sleeps: 0.8, wakes: 1.12, cloud: 0.92, dusk: 0.8 };
/** Where the great bolts come from, over the storm; on an upright phone more of the sky is seen. */
const HEIGHT = { wide: 4.6, upright: 9 };
/** How far in front of the middle a number lies. */
const NUMBER = { y: 0.24, front: 0.44 };
/** How high the gardens lie. */
const GROUND = 0.1;

interface Garden {
  hex: number;
  land: Object3D;
  plants: Group;
  fit: { wide: number; high: number };
  /** From 0, upright, to 1, out of the way. */
  bow: number;
}
interface Tween {
  passed: number;
  lasts: number;
  /** Waits for slow pictures, so that nothing of it is missed. */
  waits: boolean;
  go(k: number): void;
}

/** What draws when there is no graphics card: the processor, on every system. */
const BY_HAND = /swiftshader|llvmpipe|softpipe|basic render|software/i;

/**
 * How this browser can draw the island: with a graphics card, slowly without
 * one, or not at all.
 */
export function drawing(): 'fast' | 'slow' | null {
  const context = document.createElement('canvas').getContext('webgl2');
  if (context === null) return null;
  const known = context.getExtension('WEBGL_debug_renderer_info');
  const name = String(
    context.getParameter(known?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER),
  );
  // Browsers only keep a few of these.
  context.getExtension('WEBGL_lose_context')?.loseContext();
  return BY_HAND.test(name) ? 'slow' : 'fast';
}

/** Without a graphics card, the page needs most of the time for itself. */
const SLOW_FRAME = 500;
/** Fast screens show 120 frames a second; half of them look the same and spare the battery. */
const FRAME = 10.5;
/** A larger window is drawn less finely, or the memory of a tablet runs out. */
const MOST_PIXELS = 4_500_000;
/** More ms than this between two pictures would be a jump. */
const MISSED = 60;
/** How many ms the way in takes as a game opens. */
const OPENING = 7_500;
/** The end of a game: how the camera flies as the points are counted, and as the winner is named. */
const FINALE = {
  counts: { close: 0.84, down: 1, turn: 0.35, high: 0.3 },
  wins: {
    wide: { close: 0.92, down: 1.2, turn: 0.4, high: 1.6 },
    upright: { close: 0.98, down: 1.12, turn: 0.4, high: 1.2 },
  },
  /** In ms, for each flight, and to make room for the result. */
  flight: 4_600,
  lean: 1_400,
};
/** After this many frames the clouds have come to rest when nothing moves. */
const SETTLED = 30;

export interface WorldOptions {
  /** The shape of the island. */
  land: Land;
  /** Whether to do without movement. */
  calm: boolean;
  /** There is no graphics card: a plain picture, drawn only when something changed. */
  slow: boolean;
  /** The browser took the picture away, as it may when memory is short. */
  onLost(): void;
}

export class World {
  readonly #calmly: boolean;
  readonly #renderer: WebGLRenderer;
  readonly #composer: EffectComposer;
  readonly #bloom: UnrealBloomPass;
  readonly #scene = new Scene();
  readonly #tides = {
    time: { value: 0 },
    dusk: { value: 0 },
    sunk: { value: 0 },
  };
  readonly #materials = makeMaterials(this.#tides);
  readonly #workshop = new Workshop(this.#materials);
  readonly #clouds: Clouds;
  readonly #lights: Lights;
  readonly #eye: Eye;
  readonly #dice = new Dice();
  readonly #markers = new Markers(this.#tides);
  readonly #flares = new Flares();
  readonly #storm: Group;
  readonly #bolts = new Bolts();
  /** The island and all that stands on it: a blow moves it as one. */
  readonly #ground = new Group();
  /** What is far away; nothing without a graphics card that keeps up. */
  #scenery: Scenery | null = null;
  readonly #stop = new AbortController();

  /** All that belongs to the island as it was laid. */
  #island = new Group();
  #gardens: Garden[] = [];
  #numbers = new Map<number, Sprite>();
  #seen: Seen[] = [];
  #ticks: Tick[] = [];
  #gives = new Map<number, () => void>();
  readonly #always: Tick[] = [];
  readonly #pieces = new Map<string, { group: Group; sails: Mesh | null; key: string }>();
  #stormAt = -1;
  readonly #land: Land;

  #tweens: Tween[] = [];
  #choice: Choice | null = null;
  #chosen: number | null = null;
  #ghost: Group | null = null;
  #shining: { marks: Mark[]; left: number; lasts: number } | null = null;
  #route: readonly number[] = [];
  #party = false;
  /** What rises and passes for the winner. */
  #honours: Group | null = null;
  #twilight = 0;
  #strike = 0;
  #stormy = false;
  /** When the storm sends out its next small bolt, by the time of the world. */
  #flickers = 0;

  #frame: Frame = { width: 1, height: 1, top: 0, right: 0, bottom: 0, left: 0 };
  #running = 0;
  /** Which way the camera is on: a new one ends the last. */
  #way = 0;
  /** The same for the room that is made at the edges. */
  #leans = 0;
  /** The way in, while a game opens. */
  #opening: ((k: number) => void) | null = null;
  #last = 0;
  readonly #sharpness = new Sharpness();
  #lastEye = '';
  /** How often the dice were thrown. */
  #throws = 0;
  /** Something on the table is not as it was drawn. */
  #stale = true;
  /** How many frames nothing has changed for. */
  #still = 0;
  readonly #followers = new Set<() => void>();

  constructor(canvas: HTMLCanvasElement, { land, calm, slow, onLost }: WorldOptions) {
    this.#land = land;
    this.#calmly = calm;
    if (slow) this.#sharpness.rest(0.6);
    const renderer = new WebGLRenderer({
      canvas,
      // The composer has smooth edges of its own.
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.#renderer = renderer;
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = !slow;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    this.#eye = new Eye(canvas, this.#calm);
    this.#clouds = new Clouds(renderer, slow ? 24 : 96);
    this.#lights = new Lights(this.#scene, renderer, this.#clouds);
    const storm = makeStorm(this.#tides, this.#clouds.noise);
    this.#storm = storm.group;
    this.#always.push(storm.tick);
    this.#eye.camera.add(this.#dice.group);
    this.#scene.add(
      this.#clouds.mesh,
      this.#eye.camera,
      this.#storm,
      this.#bolts.group,
      this.#ground,
    );
    this.#ground.add(this.#markers.group, this.#flares.group);

    this.#composer = new EffectComposer(
      renderer,
      new WebGLRenderTarget(4, 4, {
        type: HalfFloatType,
        samples: 4,
        stencilBuffer: true,
      }),
    );
    this.#bloom = new UnrealBloomPass(new Vector2(4, 4), 0.14, 0.5, 1);
    // Half the size glows just as softly.
    const full = this.#bloom.setSize.bind(this.#bloom);
    this.#bloom.setSize = (width, height) => full(width / 2, height / 2);
    this.#composer.addPass(new RenderPass(this.#scene, this.#eye.camera));
    this.#composer.addPass(this.#bloom);
    this.#composer.addPass(new OutputPass());

    this.#clouds.plain = slow;
    if (!slow) {
      this.#scenery = new Scenery({
        tides: this.#tides,
        materials: this.#materials,
        clouds: this.#clouds,
        eye: this.#eye,
      });
      this.#scene.add(this.#scenery.group);
      this.#always.push(this.#scenery.tick);
    }

    const { signal } = this.#stop;
    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        cancelAnimationFrame(this.#running);
        if (!signal.aborted) onLost();
      },
      { signal },
    );
    // Whoever takes hold of the island is there at once.
    for (const touch of ['pointerdown', 'wheel'] as const)
      canvas.addEventListener(touch, () => this.#opening && this.#goHome(), {
        signal,
        passive: true,
      });
  }

  // ---- What lies on the table ----

  /** Raises the gardens of an island, in place of the one before. */
  lay({ gardens, harbours }: Board) {
    this.#stale = true;
    this.#clear();
    this.#island = new Group();
    this.#ground.add(this.#island);
    gardens.forEach(({ good, number }, hex) => {
      const { x, z } = gardenAt(this.#land, hex);
      const group = newGroup(x, z);
      this.#island.add(group);
      const gives: (() => void)[] = [];
      const plot: Plot = {
        group,
        x,
        z,
        chance: chanceFrom(777 + Math.round((x + 9) * 91 + (z + 9) * 57)),
        materials: this.#materials,
        tick: (what) => this.#ticks.push(what),
        give: (what) => gives.push(what),
      };
      if (good === null) {
        hollow(plot);
        return;
      }
      GROWS[good](plot);
      this.#gives.set(hex, () => {
        for (const give of gives) give();
      });
      // All that grows stands in a group of its own, to bow when you choose a place.
      const [land, , ...grown] = [...group.children];
      const plants = new Group();
      plants.add(...grown);
      group.add(plants);
      if (land !== undefined)
        this.#gardens.push({ hex, land, plants, fit: FIT[good], bow: 0 });
      if (number === null) return;
      const sign = numberSign(number);
      sign.position.set(x, NUMBER.y, z);
      this.#island.add(sign);
      this.#numbers.set(hex, sign);
    });
    const chance = chanceFrom(777);
    for (const harbour of harbours) {
      const { group, tick } = makeHarbour(this.#land, harbour, this.#materials, chance);
      this.#island.add(group);
      this.#ticks.push(tick);
    }
    this.#seen = [
      ...this.#land.corners.map(
        (_, i): Seen => ({ ...homeAt(this.#land, i), room: [10, 8] }),
      ),
      ...harbours.map(
        ({ edge }): Seen => ({ ...harbourAt(this.#land, edge), room: [18, 10] }),
      ),
    ];
    this.#scenery?.lay(this.#land, harbours);
    this.#stormAt = -1;
    this.#settle();
    this.#tick(0);
    this.#eye.resize(this.#frame, this.#seen);
    this.#arrive();
    this.#shade();
  }

  /** Puts these pieces on the island, and takes any others off. New ones may drop from above. */
  stand(pieces: readonly Standing[], drop: boolean) {
    this.#stale = true;
    const kept = new Set<string>();
    for (const { what, at, side } of pieces) {
      const spot = `${what === 'bridge' ? 'edge' : 'corner'} ${at}`;
      const key = `${what} ${side}`;
      kept.add(spot);
      const before = this.#pieces.get(spot);
      if (before?.key === key) continue;
      before?.group.removeFromParent();
      const { group, sails } = this.#workshop.make(what, side);
      this.#put(group, { what, at });
      this.#ground.add(group);
      this.#pieces.set(spot, { group, sails, key });
      if (drop) this.#drop(group);
    }
    for (const [spot, { group }] of this.#pieces) {
      if (kept.has(spot)) continue;
      group.removeFromParent();
      this.#pieces.delete(spot);
    }
    this.#shade();
  }

  /** Sends the storm over a garden, within `lasts` ms: lightning strikes where it arrives. */
  storm(to: number, lasts: number) {
    this.#stale = true;
    if (to === this.#stormAt) return;
    const { x, z } = gardenAt(this.#land, to);
    const from = this.#storm.position.clone();
    this.#stormAt = to;
    const still = this.#calm || lasts <= 0;
    this.#dim(still ? to : null);
    this.#tween(lasts * HITS, (k) => {
      const e = step(0, 1, k);
      this.#storm.position.set(
        from.x + (x - from.x) * e,
        STORM.y + Math.sin(e * Math.PI) * 0.7,
        from.z + (z - STORM.back - from.z) * e,
      );
    });
    if (still) return;
    this.#later(lasts * HITS, () => {
      // It may have been sent on, or the island laid anew.
      if (to !== this.#stormAt) return;
      this.#dim(to);
      this.strike();
    });
  }

  /** The number of the garden that gives nothing. */
  #dim(stormy: number | null) {
    for (const [hex, sign] of this.#numbers)
      sign.material.color
        .set(hex === stormy ? '#8d8aa6' : '#ffffff')
        .multiplyScalar(hex === stormy ? 1 : 1.25);
  }

  // ---- What can be done ----

  /** Lights up the places to choose from; evening falls meanwhile. */
  offer(choice: Choice | null) {
    this.#stale = true;
    this.#choice = choice;
    this.choose(null);
    if (choice === null) return;
    const spots = choice.places.map((at) => this.#spot({ what: choice.what, at }));
    if (this.#opening !== null || !this.#eye.sees(spots)) this.#goHome();
  }

  /** Shows a piece where it would stand. */
  choose(at: number | null) {
    this.#stale = true;
    this.#ghost?.removeFromParent();
    this.#ghost = null;
    this.#chosen = at;
    const choice = this.#choice;
    if (choice !== null && at !== null && choice.what !== 'storm') {
      this.#ghost = this.#workshop.make(choice.what, choice.side, true).group;
      this.#put(this.#ghost, { what: choice.what, at });
      this.#ghost.position.y = 0.03;
      this.#ground.add(this.#ghost);
    }
    const replaced = choice?.what === 'windmill' ? `corner ${at}` : null;
    for (const [spot, { group }] of this.#pieces) group.visible = spot !== replaced;
    this.#mark();
  }

  /** Where a place is on the screen, in CSS pixels; `high` above it, for words about it. */
  screen(place: Place, high = false): [x: number, y: number] {
    const { x, z } = this.#spot(place);
    const mill = place.what === 'windmill';
    const y = high ? (mill ? 1.15 : 0.75) : mill ? 0.3 : 0.12;
    return this.#eye.project(x, y, z);
  }

  /** The place to choose from nearest to a point on the screen, no further than `reach`. */
  nearest(x: number, y: number, reach: number): number | null {
    const { what, places } = this.#choice ?? { what: 'storm', places: [] };
    let found: number | null = null;
    let closest = reach;
    for (const at of places) {
      const [px, py] = this.screen({ what, at });
      const distance = Math.hypot(px - x, py - y);
      if (distance >= closest) continue;
      closest = distance;
      found = at;
    }
    return found;
  }

  /** The garden at a point on the screen, or `null` beside the island. */
  garden(x: number, y: number): number | null {
    const spot = this.#eye.ground(x, y, GROUND);
    return spot === null ? null : gardenNear(this.#land, spot);
  }

  // ---- What happens ----

  /** Someone's flare goes up over a garden. */
  flare(side: SideId, hex: number) {
    this.#stale = true;
    this.#flares.light(side, gardenAt(this.#land, hex), this.#frame.height * this.pixels);
  }

  /** Where a side's flare and its garden are on the screen, or `null` when none burns. */
  flareAt(
    side: SideId,
  ): Record<'garden' | 'light', readonly [x: number, y: number]> | null {
    const at = this.#flares.at(side);
    if (at === null) return null;
    return {
      garden: this.#eye.project(at.x, GROUND, at.z),
      light: this.#eye.project(at.x, at.high, at.z),
    };
  }

  /** Gardens give: they light up, their numbers hop, and petals or sparks fly. */
  give(hexes: readonly number[]) {
    this.#stale = true;
    this.#shine(
      hexes.map((hex) => ({ ...gardenAt(this.#land, hex), wide: 3.4 })),
      2.4,
    );
    if (this.#calm) return;
    for (const hex of hexes) {
      this.#gives.get(hex)?.();
      const sign = this.#numbers.get(hex);
      this.#tween(900, (k) => {
        const hop = Math.abs(Math.sin(k * Math.PI * 3)) * 0.4 * (1 - k);
        if (sign !== undefined) sign.position.y = NUMBER.y + hop;
      });
    }
  }

  /** Points out what was built, for a moment. */
  point(place: Place) {
    this.#stale = true;
    this.#shine([{ ...this.#spot(place), wide: place.what === 'bridge' ? 1 : 1.4 }], 1.6);
  }

  /** Two dice from a point on the screen; they lie after `rolls` ms and go after `lies` more. */
  roll(
    values: readonly [number, number],
    from: readonly [x: number, y: number],
    rolls: number,
    lies: number,
  ) {
    this.#stale = true;
    if (this.#calm) return;
    const { width, height, top, bottom, left, right } = this.#frame;
    const { roll, leave } = this.#dice.thrown(
      values,
      [
        (from[0] / width) * 2 - 1 - (left - right) / width,
        1 - (from[1] / height) * 2 - (bottom - top) / height,
      ],
      this.#eye.camera,
    );
    this.#tween(rolls + lies, (k) => roll(Math.min(1, (k * (rolls + lies)) / rolls)));
    this.#throws += 1;
    const now = this.#throws;
    this.#later(rolls + lies, () =>
      this.#tween(420, (k) => {
        // Someone may have the dice again already.
        if (now === this.#throws) leave(step(0, 1, k));
      }),
    );
  }

  /** A great bolt strikes the garden under the storm, and lights up the whole island. */
  strike() {
    this.#stale = true;
    if (this.#calm || this.#stormAt < 0) return;
    this.#strike = 1;
    const { x, z } = gardenAt(this.#land, this.#stormAt);
    const { upright, wide } = HEIGHT;
    const sky = this.#cloud.add(vec(0.7, this.#eye.upright ? upright : wide, -0.9));
    this.#bolts.strike(sky, vec(x, 0.14, z), 1);
    this.#flickers = this.#tides.time.value + 0.7;
  }

  /** Awake, the storm swells and flickers, and the sky around it is dark. */
  set stormy(stormy: boolean) {
    this.#stale = true;
    this.#stormy = stormy;
  }

  /** Where the storm's cloud is on the screen, in CSS pixels. */
  cloud(): [x: number, y: number] {
    const { x, y, z } = this.#cloud;
    return this.#eye.project(x, y, z);
  }

  /** Draws a route in gold, and none when there is nothing in it. */
  route(edges: readonly number[]) {
    this.#stale = true;
    this.#route = edges;
    this.#markers.route(edges.map((edge) => bridgeAt(this.#land, edge)));
  }

  /** How much of the evening has come while the game is played, from 0 to 1. */
  set twilight(much: number) {
    this.#stale = true;
    this.#twilight = much;
  }

  /** The game is won: evening falls, and the camera comes closer. */
  finale() {
    this.#begin();
    this.#fly(FINALE.counts);
  }

  /** Light over some homes, as their points are counted. */
  light(homes: readonly number[]) {
    this.#stale = true;
    this.#shine(
      homes.map((at) => ({ ...homeAt(this.#land, at), wide: 1.7 })),
      2.2,
    );
  }

  /**
   * The winner's evening: lanterns rise from their homes and the camera goes
   * round the island. Whoever sees the `whole` of it also sees the whale.
   */
  celebrate(side: SideId, homes: readonly number[], whole: boolean) {
    this.#begin();
    if (this.#honours !== null) return;
    const honours = new Group();
    this.#honours = honours;
    this.#island.add(honours);
    // Nobody needs the signs any more.
    this.#island.traverse((part) => {
      if (part instanceof Sprite) part.visible = false;
    });
    if (this.#calm) return;
    const { time } = this.#tides;
    this.#ticks.push(
      riseLanterns(
        honours,
        homes.map((home) => homeAt(this.#land, home)),
        side,
        time.value,
      ),
    );
    if (!whole) return;
    const { upright, facing } = this.#eye;
    const flight = upright ? FINALE.wins.upright : FINALE.wins.wide;
    const around = facing + flight.turn;
    if (this.#scenery !== null && this.#scenery.passing === null)
      this.#ticks.push(honour(honours, this.#tides, around, upright, time.value));
    this.#fly(flight);
  }

  /** The camera is yours again. */
  release() {
    if (this.#opening !== null) this.#arrive();
    this.#way++;
    this.#eye.release();
  }

  // ---- How it is seen ----

  /** The window changed, or what lies over its edges. */
  resize(frame: Frame) {
    const before = this.#frame;
    const same = (Object.keys(frame) as (keyof Frame)[]).every(
      (side) => frame[side] === before[side],
    );
    if (same) return;
    const turned = frame.width !== before.width || frame.height !== before.height;
    if (this.#party && !turned) {
      this.#lean(before, frame);
      return;
    }
    this.#leans++;
    this.#frame = frame;
    this.#size();
    if (turned || this.#running === 0) this.#arrive();
    // The way in ends where home is now.
    else if (this.#opening !== null) this.#opening = this.#eye.wayIn();
    // Whoever has moved the camera keeps their view while only the edges change.
    else if (!this.#eye.moved) this.#goHome();
  }

  get above() {
    return this.#eye.above;
  }
  set above(above: boolean) {
    this.#stale = true;
    this.#eye.above = above;
    this.#turnHomes();
    this.#goHome();
  }

  /** Calls `what` after every frame in which the camera moved; returns what ends it. */
  follow(what: () => void): () => void {
    this.#followers.add(what);
    return () => this.#followers.delete(what);
  }

  /** Flies in from far away, as a game begins. */
  open() {
    // Whoever has something to choose needs to see it.
    if (this.#calm || this.#choice !== null) return;
    this.#opening = this.#eye.wayIn();
    const mine = ++this.#way;
    const go = (k: number) => {
      if (mine !== this.#way) return;
      this.#opening?.(glide(k));
      if (k === 1) this.#opening = null;
    };
    this.#tween(OPENING, go, true);
  }

  /** Draws from now on. */
  start() {
    this.#last = performance.now();
    this.#running = requestAnimationFrame(this.#loop);
  }

  dispose() {
    this.#stop.abort();
    cancelAnimationFrame(this.#running);
    this.#clear();
    this.#forsake();
    this.#markers.group.removeFromParent();
    for (const part of [this.#storm, this.#markers.group, this.#dice.group])
      disposeAll(part);
    this.#flares.dispose();
    this.#bolts.dispose();
    this.#workshop.dispose();
    for (const material of Object.values(this.#materials)) material.dispose();
    this.#eye.dispose();
    this.#lights.dispose();
    this.#clouds.dispose();
    for (const pass of this.#composer.passes) pass.dispose();
    this.#composer.dispose();
    this.#renderer.dispose();
    // A browser only has so many, and takes its time to find out that one is free.
    this.#renderer.forceContextLoss();
  }

  // ---- Inside ----

  #spot({ what, at }: Place): Spot & { turn?: number } {
    if (what === 'storm') return gardenAt(this.#land, at);
    return what === 'bridge' ? bridgeAt(this.#land, at) : homeAt(this.#land, at);
  }

  /** Homes look at the camera, bridges lie along their edge. */
  #put(group: Group, place: Place) {
    const { x, z, turn } = this.#spot(place);
    group.position.set(x, 0, z);
    group.rotation.y = turn ?? this.#eye.around;
  }

  /** The camera has another home, as when a phone is turned: all homes look there. */
  #turnHomes() {
    const { around } = this.#eye;
    for (const { group, key } of this.#pieces.values())
      if (!key.startsWith('bridge')) group.rotation.y = around;
    if (this.#choice?.what !== 'bridge' && this.#ghost !== null)
      this.#ghost.rotation.y = around;
    this.#shade();
  }

  #drop(group: Group) {
    this.#tween(520, (k) => {
      group.position.y = (1 - k) ** 2 * 1.2;
      const squash = k > 0.75 ? 1 - Math.sin((k - 0.75) * 4 * Math.PI) * 0.12 : 1;
      group.scale.set(2 - squash, squash, 2 - squash);
      if (k === 1) this.#shade();
    });
  }

  #shine(marks: Mark[], lasts: number) {
    this.#shining = { marks, left: lasts, lasts };
  }

  /** The marks on the places to choose from. */
  #mark() {
    const choice = this.#choice;
    if (choice === null) {
      this.#markers.places([], 'ring');
      return;
    }
    const { what, first } = choice;
    const [small, bridge, storm] = [first, what === 'bridge', what === 'storm'];
    this.#markers.places(
      choice.places
        .filter((at) => at !== this.#chosen)
        .map((at) => ({
          ...this.#spot({ what, at }),
          y: what === 'windmill' ? 0.62 : 0.14,
          size: storm ? 1.7 : small && !bridge ? 0.8 : 1,
          wide: storm ? 1.6 : bridge ? 0.75 : small ? 0.55 : 1,
          high: bridge || small ? 0.6 : 1,
        })),
      bridge ? 'bar' : 'ring',
    );
  }

  /** How far a garden bows, so what is behind it can be seen. */
  #bowOf(hex: number): number {
    if (this.#eye.above) return 0.7;
    const choice = this.#choice;
    if (choice === null || choice.what === 'storm') return 0;
    if (choice.first) return 0.25;
    const beside = choice.places.some((at) =>
      (choice.what === 'bridge'
        ? edgeOf(this.#land, at).ends.flatMap(
            (corner) => cornerOf(this.#land, corner).hexes,
          )
        : cornerOf(this.#land, at).hexes
      ).includes(hex),
    );
    return beside ? 1 : 0;
  }

  #tween(lasts: number, go: (k: number) => void, waits = false) {
    if (this.#calm || lasts <= 0) {
      go(1);
      return;
    }
    go(0);
    this.#tweens.push({ passed: 0, lasts, waits, go });
  }

  #later(wait: number, what: () => void) {
    this.#tweens.push({
      passed: 0,
      lasts: wait,
      waits: false,
      go: (k) => {
        if (k === 1) what();
      },
    });
  }

  /** Home at once. */
  #arrive() {
    this.#way++;
    this.#opening = null;
    this.#eye.home();
  }

  #goHome() {
    this.#opening = null;
    const way = this.#eye.wayHome();
    const mine = ++this.#way;
    this.#tween(650, (k) => {
      if (mine !== this.#way) return;
      way(step(0, 1, k));
      // What the clouds kept from so quick a turn is no use here.
      if (k === 1) this.#clouds.fresh = true;
    });
  }

  /** The end begins: everything stands as it is seen from the side. */
  #begin() {
    this.#stale = true;
    this.#party = true;
    if (!this.#eye.above) return;
    this.#eye.above = false;
    this.#turnHomes();
    this.#settle();
  }

  #fly(flight: Flight) {
    if (this.#calm) return;
    this.#opening = null;
    const way = this.#eye.flight(flight);
    const mine = ++this.#way;
    const go = (k: number) => {
      if (mine === this.#way) way(step(0, 1, k));
    };
    this.#tween(FINALE.flight, go, true);
  }

  /** Makes room at the edges bit by bit, and leaves the camera where it is. */
  #lean(before: Frame, frame: Frame) {
    const mine = ++this.#leans;
    const between = (side: 'top' | 'right' | 'bottom' | 'left', k: number) =>
      before[side] + (frame[side] - before[side]) * k;
    this.#tween(FINALE.lean, (k) => {
      if (mine !== this.#leans) return;
      const by = step(0, 1, k);
      this.#stale = true;
      this.#frame = {
        ...frame,
        top: between('top', by),
        right: between('right', by),
        bottom: between('bottom', by),
        left: between('left', by),
      };
      this.#eye.resize(this.#frame, this.#seen);
    });
  }

  #size() {
    this.#stale = true;
    // Where nothing moves, no bolt may stay in the sky.
    this.#bolts.group.visible = !this.#calm;
    if (this.#calm) this.#sink(0);
    const { width, height } = this.#frame;
    const { pixels } = this;
    this.#renderer.setPixelRatio(pixels);
    this.#renderer.setSize(width, height, false);
    this.#composer.setPixelRatio(pixels);
    this.#composer.setSize(width, height);
    this.#clouds.size(width * pixels, height * pixels);
    this.#eye.resize(this.#frame, this.#seen);
    this.#scenery?.fit(width, height, this.#renderer.getDrawingBufferSize(new Vector2()));
    this.#turnHomes();
    this.#settle();
  }

  get #cloud(): Vector3 {
    const { position, scale } = this.#storm;
    return position.clone().add(vec(0, AWAKE.cloud * scale.y, 0));
  }

  #sink(high: number) {
    this.#ground.position.y = high;
    this.#tides.sunk.value = high;
  }

  /** The storm grows or shrinks, sends out small bolts, and the island swings after a blow. */
  #brew(passed: number) {
    const { scale, position } = this.#storm;
    const goal = this.#stormy ? AWAKE.wakes : AWAKE.sleeps;
    scale.setScalar(scale.x + (goal - scale.x) * Math.min(1, passed * 2.6));
    const now = this.#tides.time.value;
    if (this.#stormy && passed > 0 && now > this.#flickers) {
      this.#flickers = now + 0.42 + Math.random() * 0.9;
      const turn = Math.random() * TAU;
      const to = vec(Math.cos(turn) * 0.55, 0.1, STORM.back + Math.sin(turn) * 0.45);
      this.#bolts.strike(this.#cloud, to.add(position), 0.3);
    }
    this.#sink(this.#bolts.tick(passed));
  }

  /** By itself nothing moves: as someone asked for, or because every picture takes the page's own time. */
  get #calm() {
    return this.#calmly || this.#sharpness.rests;
  }

  private get pixels() {
    const { width, height } = this.#frame;
    const most = Math.sqrt(MOST_PIXELS / (width * height));
    return (
      Math.min(devicePixelRatio, this.#sharpness.rests ? 1 : 2, most) *
      this.#sharpness.value
    );
  }

  /** Light and plants as they are for the time of day. */
  #settle() {
    const dusk = this.#tides.dusk.value;
    this.#lights.set(dusk);
    this.#bloom.strength = 0.14 + 0.3 * dusk;
    for (const { land, plants, fit, bow } of this.#gardens) {
      const height = 1 - 0.5 * bow;
      plants.scale.set(fit.wide, fit.high * height, fit.wide);
      land.scale.y = height;
    }
    const size = this.#eye.above ? 0.6 : this.#frame.width < 600 ? 0.62 : 0.46;
    for (const sign of this.#numbers.values()) sign.scale.setScalar(size);
  }

  #shade() {
    this.#renderer.shadowMap.needsUpdate = true;
  }

  #tick(passed: number) {
    const { time } = this.#tides;
    time.value += passed;
    for (const tick of this.#always) tick(time.value, passed);
    this.#brew(passed);
    // Nobody else sets out while the winner is honoured.
    if (passed > 0 && (!this.#party || this.#scenery?.passing !== null))
      this.#scenery?.visit(time.value, passed);
    for (const tick of this.#ticks) tick(time.value, passed);
    for (const { sails } of this.#pieces.values())
      if (sails !== null) sails.rotation.z = -time.value * 0.6;
  }

  readonly #loop = (now: number) => {
    this.#running = requestAnimationFrame(this.#loop);
    const spent = now - this.#last;
    if (spent < (this.#sharpness.rests ? SLOW_FRAME : FRAME)) return;
    this.#last = now;
    if (document.hidden) return;
    this.#watch(spent);
    this.#play(spent);
    const passed = Math.min(MISSED, spent) / 1000;
    this.#eye.update(passed, this.#party && !this.#calm);
    if (!this.#calm) this.#tick(passed);
    const changed = this.#evening(passed);
    this.#shineOn(spent / 1000);
    this.#face();
    const eye = this.#eye.camera.matrixWorld.elements.join();
    const moved = eye !== this.#lastEye;
    this.#lastEye = eye;
    const burns = this.#flares.tick(spent / 1000, this.#calm);
    const waits = this.#tweens.length > 0 || this.#shining !== null || burns;
    this.#still = this.#stale || changed || moved || waits ? 0 : this.#still + 1;
    // Without movement the same picture would be drawn again and again.
    if (this.#calm && this.#still > (this.#sharpness.rests ? 0 : SETTLED)) return;
    this.#stale = false;
    this.#clouds.draw(this.#eye.camera, this.#tides.time.value, changed || moved);
    if (this.#sharpness.plain) this.#renderer.render(this.#scene, this.#eye.camera);
    else this.#composer.render(passed);
    if (moved) for (const follower of this.#followers) follower();
  };

  /** Goes on with everything that is on its way. Time that was missed has passed all the same. */
  #play(spent: number) {
    const all = this.#tweens;
    this.#tweens = [];
    for (const tween of all) {
      tween.passed += tween.waits ? Math.min(MISSED, spent) : spent;
      const k = Math.min(1, tween.passed / tween.lasts);
      tween.go(k);
      if (k < 1) this.#tweens.push(tween);
    }
  }

  /** Lets evening fall or day come, and the plants bow or rise. True while the light changes. */
  #evening(passed: number): boolean {
    const { dusk } = this.#tides;
    const goal =
      this.#choice !== null || this.#party
        ? 1
        : this.#route.length > 0
          ? 0.75
          : Math.max(this.#twilight, this.#stormy ? AWAKE.dusk : 0);
    // What everyone shall notice comes slowly; what you do yourself is there at once.
    const slow =
      this.#choice === null &&
      this.#route.length === 0 &&
      !this.#stormy &&
      dusk.value < goal;
    const by = this.#calm ? 1 : Math.min(1, passed * (slow ? 1.6 : 4.5));
    const towards = (value: number, to: number, near: number) => {
      const next = value + (to - value) * by;
      return Math.abs(to - next) < near ? to : next;
    };
    const turned = dusk.value !== goal;
    dusk.value = towards(dusk.value, goal, 0.004);
    let bent = false;
    for (const garden of this.#gardens) {
      const bow = this.#bowOf(garden.hex);
      if (garden.bow === bow) continue;
      garden.bow = towards(garden.bow, bow, 0.01);
      bent = true;
    }
    if (bent) this.#shade();
    if (turned || bent || this.#strike > 0) this.#settle();
    if (this.#strike > 0) {
      this.#strike = Math.max(0, this.#strike - passed / 1.3);
      this.#lights.strike(this.#strike);
    }
    return turned || this.#strike > 0;
  }

  #shineOn(passed: number) {
    const shining = this.#shining;
    if (shining === null) return;
    shining.left -= passed;
    const over = shining.left <= 0;
    if (over) {
      this.#shining = null;
      this.#stale = true;
    }
    // The places to choose from have light of their own.
    if (this.#choice !== null) return;
    const high = 1.9 * Math.sin(Math.max(0, shining.left / shining.lasts) * Math.PI);
    this.#markers.beams(over ? [] : shining.marks.map((mark) => ({ ...mark, high })));
  }

  /** Numbers lie in front of their garden, wherever you look from. */
  #face() {
    this.#lights.haze(this.#eye.distance);
    const around = this.#eye.facing;
    const front = this.#eye.above ? 0 : NUMBER.front;
    for (const [hex, sign] of this.#numbers) {
      const { x, z } = gardenAt(this.#land, hex);
      sign.position.x = x + Math.sin(around) * front;
      sign.position.z = z + Math.cos(around) * front;
    }
    this.#markers.shine(this.#calm ? 1 : 0.8 + 0.2 * Math.sin(this.#last / 260));
  }

  /** Draws as finely as the device can keep up with, and at last without clouds and glow. */
  #watch(ms: number) {
    if (!this.#sharpness.frame(ms)) return;
    this.#clouds.plain = this.#sharpness.plain;
    if (this.#sharpness.plain) this.#forsake();
    if (this.#sharpness.rests) {
      this.#lights.sun.castShadow = false;
      this.#eye.controls.enableDamping = false;
      if (this.#opening !== null) this.#arrive();
      // Nothing moves from now on, so nothing may hang in the sky.
      if (this.#honours !== null) {
        this.#honours.removeFromParent();
        disposeAll(this.#honours);
        this.#ticks = [];
      }
    }
    this.#size();
  }

  /** What is far away takes time that the island needs. */
  #forsake() {
    const scenery = this.#scenery;
    if (scenery === null) return;
    this.#scenery = null;
    this.#always.splice(this.#always.indexOf(scenery.tick), 1);
    scenery.dispose();
  }

  #clear() {
    this.#island.removeFromParent();
    disposeAll(this.#island);
    this.#ticks = [];
    this.#gives.clear();
    this.#gardens = [];
    this.#numbers.clear();
    this.#shining = null;
    this.#party = false;
    this.#honours = null;
  }
}

/** From 0 to 1, slowly at both ends. */
const glide = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);

/** Lets go of everything drawn only here; the shared materials stay. */
function disposeAll(root: Object3D) {
  root.traverse((part) => {
    if (part instanceof Mesh) part.geometry.dispose();
    if (part instanceof InstancedMesh) part.dispose();
    if (part instanceof Sprite) {
      const { material } = part;
      material.map?.dispose();
      material.dispose();
    }
  });
}
