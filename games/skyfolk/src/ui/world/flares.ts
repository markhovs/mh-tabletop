/** Flares: a spark climbs from a garden, opens in someone's colour, and sinks. */
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three';

import type { SideId } from '../../content/people';
import { FLARE } from '../flare';
import type { Spot } from './places';
import { step } from './sculpt';

/** How each side's colour burns: the third is dark, so its flare is pale instead. */
const GLOW = ['#ff4a34', '#3d8dff', '#d3cff2', '#d765ff', '#2ff0dc', '#fff3c8'] as const;
/** How high it opens, and how high its light is where nothing moves. */
const HIGH = { opens: 1.75, calm: 0.55 };
const SPARKS = 34;
/** It is drawn over all that grows, one part over the other. */
const ORDER = { ground: 13, tail: 16, sparks: 17, star: 18 };
const FADES = 0.75;

const drawn = (paint: (c: CanvasRenderingContext2D) => void): Texture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context !== null) paint(context);
  return new CanvasTexture(canvas);
};

export const drawHalo = () =>
  drawn((c) => {
    const light = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, '#fff');
    light.addColorStop(0.18, '#ffffff90');
    light.addColorStop(0.5, '#ffffff26');
    light.addColorStop(1, '#fff0');
    c.fillStyle = light;
    c.fillRect(0, 0, 128, 128);
  });

const drawStar = () =>
  drawn((c) => {
    c.translate(64, 64);
    for (let i = 0; i < 8; i++) {
      const long = i % 2 === 0 ? 62 : 34;
      const light = c.createLinearGradient(0, 0, long, 0);
      light.addColorStop(0, '#fff');
      light.addColorStop(1, '#fff0');
      c.fillStyle = light;
      c.beginPath();
      c.moveTo(0, -4);
      c.lineTo(long, 0);
      c.lineTo(0, 4);
      c.fill();
      c.rotate(Math.PI / 4);
    }
  });

const OVER_ALL = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
} as const;

/** Where the garden ends, in light, and a wave that runs outwards from there. */
const GROUND = {
  vertexShader: `
    varying vec2 spot;
    void main() {
      spot = position.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 tint;
    uniform float strength, wave;
    varying vec2 spot;
    float hex(vec2 q) {
      q = abs(q);
      return max(q.x, dot(q, vec2(0.5, 0.8660254)));
    }
    void main() {
      float d = hex(spot) / 0.8660254;
      float line = smoothstep(0.075, 0.0, abs(d - 0.93));
      float beside = exp(-abs(d - 0.93) * 9.0);
      float inside = smoothstep(1.0, 0.9, d) * (0.2 + 0.22 * d * d);
      float runs = smoothstep(0.1, 0.0, abs(d - 0.93 - wave * 0.8))
        * (1.0 - wave) * step(0.001, wave) * step(0.9, d);
      float light = clamp(line + beside * 0.5 + inside + runs * 0.8, 0.0, 1.0);
      gl_FragColor = vec4(
        mix(tint, vec3(1.0), line * 0.45) * 1.35,
        light * strength * smoothstep(1.8, 1.2, d)
      );
      #include <colorspace_fragment>
    }`,
};

/** Each spark flies off in its own way, slows down and falls. */
const FALLING = {
  vertexShader: `
    uniform float since, tall;
    varying float bright;
    void main() {
      vec3 at = position * 0.95 * (1.0 - exp(-since * 3.2));
      at.y -= 0.34 * since * since;
      bright = clamp(1.0 - since / 1.9, 0.0, 1.0)
        * (0.65 + 0.35 * sin(since * 26.0 + position.x * 40.0));
      vec4 seen = modelViewMatrix * vec4(at, 1.0);
      gl_Position = projectionMatrix * seen;
      gl_PointSize = tall * 0.2 / -seen.z;
    }`,
  fragmentShader: `
    uniform vec3 tint;
    varying float bright;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float k = pow(clamp(1.0 - d, 0.0, 1.0), 1.7);
      gl_FragColor = vec4(mix(tint, vec3(1.0), k * 0.75) * 1.6, min(1.0, k * 1.8) * bright);
      #include <colorspace_fragment>
    }`,
};

/** The ways the sparks fly off in, evenly to all sides but straight down. */
const ways = () =>
  Array.from({ length: SPARKS }, (_, i) => {
    const y = 1 - ((i + 0.5) / SPARKS) * 1.7;
    const out = Math.sqrt(Math.max(0, 1 - y * y));
    const turn = i * 2.39996;
    const speed = 0.75 + Math.random() * 0.5;
    return [Math.cos(turn) * out * speed, y * speed, Math.sin(turn) * out * speed];
  }).flat();

/** The flare of one side, used again and again: making its light anew would hold up the picture. */
class Fire {
  readonly group = new Group();
  readonly #shines = {
    tint: { value: new Color() },
    strength: { value: 0 },
    wave: { value: 0 },
  };
  readonly #falls = {
    tint: this.#shines.tint,
    since: { value: 9 },
    tall: { value: 1 },
  };
  /** Colour that covers what is behind it: added light alone is lost in a bright sky. */
  readonly #veil: Sprite;
  readonly #tail: Sprite;
  readonly #glow: Sprite;
  readonly #star: Sprite;
  readonly #sparks: Points;
  /** In seconds, or `null` while there is none. */
  #passed: number | null = null;
  /** It was just lit: the time since the last picture is not its own. */
  #fresh = false;
  high = 0;

  constructor(side: SideId, halo: Texture, star: Texture) {
    const own = this.#shines.tint.value.set(GLOW[side]);
    const ground = new Mesh(
      new PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2),
      new ShaderMaterial({ ...OVER_ALL, ...GROUND, uniforms: this.#shines }),
    );
    ground.position.y = 0.09;
    ground.renderOrder = ORDER.ground;
    const light = (map: Texture, colour: Color, order: number, adds = true) => {
      const sprite = new Sprite(
        new SpriteMaterial({
          ...OVER_ALL,
          map,
          color: colour,
          opacity: 0,
          blending: adds ? AdditiveBlending : NormalBlending,
        }),
      );
      sprite.renderOrder = order;
      return sprite;
    };
    const lit = (by: number) => own.clone().multiplyScalar(by);
    this.#tail = light(halo, lit(1.6), ORDER.tail, false);
    this.#veil = light(halo, lit(1.1), ORDER.tail, false);
    this.#glow = light(halo, lit(1.5), ORDER.sparks);
    const pale = own.clone().lerp(new Color('#fff'), 0.55).multiplyScalar(1.7);
    this.#star = light(star, pale, ORDER.star);
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(ways(), 3));
    this.#sparks = new Points(
      shape,
      new ShaderMaterial({ ...OVER_ALL, ...FALLING, uniforms: this.#falls }),
    );
    this.#sparks.renderOrder = ORDER.sparks;
    this.#sparks.frustumCulled = false;
    this.group.add(ground, this.#veil, this.#glow, this.#star, this.#tail, this.#sparks);
  }

  get burns() {
    return this.#passed !== null;
  }

  /** `tall` is the height of the picture in dots, for the size of the sparks. */
  light({ x, z }: Spot, tall: number) {
    this.group.position.set(x, 0, z);
    this.group.visible = true;
    this.#falls.tall.value = tall;
    this.#passed = 0;
    this.#fresh = true;
  }

  tick(passed: number, calm: boolean) {
    if (this.#passed === null) return;
    if (!this.#fresh) this.#passed += passed;
    this.#fresh = false;
    const t = this.#passed;
    if (t >= FLARE.lasts) {
      this.#passed = null;
      this.group.visible = false;
      return;
    }
    const fade = 1 - step(FLARE.lasts - FADES, FLARE.lasts, t);
    const since = t - FLARE.climbs;
    const { strength, wave } = this.#shines;
    const parts = [this.#veil, this.#glow, this.#star, this.#tail, this.#sparks];
    for (const part of parts) part.visible = !calm;
    if (calm) {
      this.high = HIGH.calm;
      strength.value = Math.min(1, t * 5) * fade;
      wave.value = 0;
      return;
    }
    const open = since > 0;
    this.high = open
      ? HIGH.opens - 0.13 * since ** 1.5
      : 0.15 + (HIGH.opens - 0.15) * (1 - (1 - t / FLARE.climbs) ** 2.4);
    strength.value =
      fade *
      (open
        ? (0.45 + 0.55 * step(0, 0.1, since)) * (0.86 + 0.14 * Math.sin(since * 9))
        : 0.45 * step(0, 0.15, t));
    wave.value = open ? Math.min(1, since / 0.7) : 0;

    const wide = open ? 1 + 1.1 * Math.exp(-since * 7) : 0;
    const flickers = 1 + 0.07 * Math.sin(t * 41) + 0.05 * Math.sin(t * 67);
    for (const [light, small, full] of [
      [this.#veil, 0.5, 2],
      [this.#glow, 0.4, 1.3 * flickers],
      [this.#star, 0.4, 1.25 * flickers],
    ] as const) {
      light.position.y = this.high;
      light.scale.setScalar(open ? full * wide : small);
      light.material.opacity = fade;
    }
    this.#star.material.rotation = since * 0.5;
    this.#tail.scale.set(0.24, Math.max(0.05, this.high * 0.8), 1);
    this.#tail.position.y = this.high * 0.6;
    this.#tail.material.opacity = 0.8 * (1 - step(0, 0.3, since));
    this.#sparks.position.y = HIGH.opens;
    this.#sparks.visible = open;
    this.#falls.since.value = Math.max(0, since);
  }

  dispose() {
    for (const part of this.group.children) {
      if (part instanceof Mesh || part instanceof Points) part.geometry.dispose();
      if (part instanceof Mesh || part instanceof Points || part instanceof Sprite)
        part.material.dispose();
    }
  }
}

export class Flares {
  readonly group = new Group();
  readonly #halo = drawHalo();
  readonly #star = drawStar();
  readonly #fires = new Map<SideId, Fire>();
  /**
   * The first is there from the start, still dark: with the first pictures the
   * graphics card gets to know how to draw it, and not as someone waits for it.
   */
  #unseen = 2;

  constructor() {
    this.#fire(0);
  }

  #fire(side: SideId): Fire {
    const known = this.#fires.get(side);
    if (known !== undefined) return known;
    const fire = new Fire(side, this.#halo, this.#star);
    this.#fires.set(side, fire);
    this.group.add(fire.group);
    return fire;
  }

  light(side: SideId, spot: Spot, tall: number) {
    this.#fire(side).light(spot, tall);
  }

  /** Where a side's flare is, or `null` when none burns. */
  at(side: SideId): (Spot & { high: number }) | null {
    const fire = this.#fires.get(side);
    if (fire === undefined || !fire.burns) return null;
    const { x, z } = fire.group.position;
    return { x, z, high: fire.high };
  }

  /** Goes on by so many seconds. True when the picture is another one now. */
  tick(passed: number, calm: boolean): boolean {
    let changed = false;
    if (this.#unseen > 0) this.#unseen -= 1;
    for (const fire of this.#fires.values()) {
      if (fire.burns) changed = true;
      else if (this.#unseen === 0) fire.group.visible = false;
      fire.tick(passed, calm);
    }
    return changed;
  }

  dispose() {
    for (const fire of this.#fires.values()) fire.dispose();
    this.#halo.dispose();
    this.#star.dispose();
  }
}
