/** The camera: it shows the whole island, and lets you come closer and look around. */
import { PerspectiveCamera, Spherical, Vector3 } from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';

/** A window on the island, and what lies over its edges, in CSS pixels. */
export interface Frame {
  width: number;
  height: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
  /** How far the banners reach over the window's first corner. */
  flags: number;
  below: number;
}

/** What must be seen from the start, and how much room it takes around it on the screen. */
export interface Seen {
  x: number;
  z: number;
  room: readonly [across: number, up: number];
}

/** How far the middle of the picture may be from the middle of the island, and of a map. */
const REACH = { island: 4.6, map: 7 };
/** How large the sky's unit of length is at least, in pixels; a garden is almost two wide. */
const SMALLEST = 16;
/** Where the way in begins: how far away, how low, how far around, and how high it looks. */
const OPENING = { far: { wide: 27, upright: 34 }, low: 1.45, turn: -1.15, high: 4.4 };
/** How a flight around the island ends: how close, how low, how much further around, and how high it looks. */
export interface Flight {
  /** As a part of the distance at home. */
  close: number;
  down: number;
  turn: number;
  high: number;
}
/** How much higher the camera stands for how high it looks. */
const LIFT = 0.4;

/** How far out something behind the camera is, in halves of the screen. */
const AWAY = 9;

/** How far the picture may move down to where the banners end, as parts of the way. */
const LOWER = [0, 0.25, 0.5, 0.75, 1];

/** Before there is a window. */
export const EMPTY: Frame = {
  width: 1,
  height: 1,
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  flags: 0,
  below: 0,
};

export class Eye {
  readonly camera = new PerspectiveCamera(32, 1, 0.1, 220);
  readonly controls: MapControls;
  /** Straight from above. */
  above = false;
  /** Whoever looks has moved it from where it began. */
  moved = false;
  #frame = EMPTY;
  #seen: readonly Seen[] = [];
  /** What the camera looks at from home. */
  readonly #middle = new Vector3();
  #reach = REACH.island;
  readonly #point = new Vector3();

  constructor(canvas: HTMLCanvasElement, calm: boolean) {
    this.controls = new MapControls(this.camera, canvas);
    this.controls.enableDamping = !calm;
    this.controls.minDistance = 3;
    this.controls.maxPolarAngle = 1.36;
    // The keys go through the places instead.
    this.controls.stopListenToKeyEvents();
    this.controls.addEventListener('start', () => {
      this.moved = true;
    });
  }

  get upright() {
    return this.#frame.width < this.#frame.height;
  }

  /** The side of the island that is in front in this window. */
  get side(): number {
    return this.upright ? -Math.PI / 2 : 0.2;
  }

  /** Which way around the island the camera stands at home; homes look there. */
  get around(): number {
    return this.above && !this.upright ? 0 : this.side;
  }

  /** Where the camera stands: how far down from the top, and which way around. */
  get angle(): readonly [down: number, around: number] {
    const { around } = this;
    if (this.above) return [0.002, around];
    if (!this.upright) return [0.78, around];
    // Lower down where there is little height, so that the gardens stay large.
    const [near] = [0.64, 0.78, 0.9]
      .map((down) => ({ down, distance: this.#distance(down, around) }))
      .sort((a, b) => a.distance - b.distance);
    return [near?.down ?? 0.64, around];
  }

  /** Where something is on the screen, in CSS pixels, or which way out of it. */
  project(x: number, y: number, z: number): [x: number, y: number] {
    const point = this.#point.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    const behind = point.z >= 0;
    point.applyMatrix4(this.camera.projectionMatrix);
    // What is behind the camera comes out mirrored: it is far out on the other side.
    const by = behind ? -AWAY / Math.max(1e-6, Math.hypot(point.x, point.y)) : 1;
    return [
      ((point.x * by + 1) / 2) * this.#frame.width,
      ((1 - point.y * by) / 2) * this.#frame.height,
    ];
  }

  /** Where a point on the screen meets the island, `y` high, or `null` in the sky. */
  ground(left: number, top: number, y: number): { x: number; z: number } | null {
    const { position } = this.camera;
    const { width, height } = this.#frame;
    const way = this.#point
      .set((left / width) * 2 - 1, 1 - (top / height) * 2, 0.5)
      .unproject(this.camera)
      .sub(position);
    if (way.y >= 0) return null;
    const far = (y - position.y) / way.y;
    return { x: position.x + way.x * far, z: position.z + way.z * far };
  }

  /** A map has its islands anywhere: all of it is seen when the camera looks at their middle. */
  look({ x, z }: { x: number; z: number }, isMap: boolean) {
    this.#middle.set(x, 0, z);
    this.#reach = isMap ? REACH.map : REACH.island;
  }

  /** `seen` is always there; what is `far` out comes and goes, and never moves the picture down. */
  resize(frame: Frame, seen: readonly Seen[], far: readonly Seen[] = []) {
    this.#seen = seen;
    const { top, below } = frame;
    let best = Number.POSITIVE_INFINITY;
    let lower = top;
    // A wide map is larger some way down than behind the banners' corner.
    for (const part of below > top ? LOWER : []) {
      this.#show({ ...frame, top: top + (below - top) * part });
      const distance = this.#distance(...this.angle);
      if (distance >= best) continue;
      best = distance;
      lower = this.#frame.top;
    }
    this.#show({ ...frame, top: lower });
    this.#seen = [...seen, ...far];
  }

  /** What is free for the island, once the picture has moved down. */
  get frame(): Frame {
    return this.#frame;
  }

  #show(frame: Frame) {
    this.#frame = frame;
    const { width, height, top, right, bottom, left } = frame;
    this.camera.aspect = width / height;
    this.camera.setViewOffset(
      width,
      height,
      (right - left) / 2,
      (bottom - top) / 2,
      width,
      height,
    );
    this.camera.updateProjectionMatrix();
  }

  /** How far away all of the island is in the picture. */
  #distance(down: number, around: number): number {
    const { width, height, top, right, bottom, left, flags, below } = this.#frame;
    const { position, quaternion } = this.camera.clone();
    let distance = 8;
    // Rather than smaller than this, a map reaches under what lies around it.
    const most =
      height / (2 * Math.tan(((this.camera.fov / 2) * Math.PI) / 180) * SMALLEST);
    for (; distance < most; distance *= 1.035) {
      this.camera.position
        .setFromSphericalCoords(distance, down, around)
        .add(this.#middle);
      this.camera.lookAt(this.#middle);
      this.camera.updateMatrixWorld();
      const fits = this.#seen.every(({ x, z, room: [across, up] }) => {
        const [px, py] = this.project(x, 0.25, z);
        return (
          px > left + across &&
          px < width - right - across &&
          py > top + up &&
          (px > flags || py > below) &&
          py < height - bottom - up
        );
      });
      if (fits) break;
    }
    // This was only to measure.
    this.camera.position.copy(position);
    this.camera.quaternion.copy(quaternion);
    this.camera.updateMatrixWorld();
    return distance;
  }

  /** All of the island, at once. */
  home() {
    const [down, around] = this.angle;
    const distance = this.#distance(down, around);
    this.moved = false;
    this.controls.enabled = true;
    this.controls.target.copy(this.#middle);
    this.camera.position.setFromSphericalCoords(distance, down, around).add(this.#middle);
    this.controls.maxDistance = distance * 1.25;
    this.controls.update();
  }

  /** The way there from where the camera is, from 0 to 1. */
  wayHome(): (k: number) => void {
    const { controls, camera } = this;
    const from = new Spherical().setFromVector3(
      camera.position.clone().sub(controls.target),
    );
    const target = controls.target.clone();
    const [down, around] = this.angle;
    const distance = this.#distance(down, around);
    const turn = Math.atan2(Math.sin(around - from.theta), Math.cos(around - from.theta));
    this.moved = false;
    controls.enabled = false;
    controls.enableRotate = !this.above;
    controls.maxDistance = distance * 1.25;
    return (k) => {
      controls.target.lerpVectors(target, this.#middle, k);
      camera.position
        .setFromSphericalCoords(
          from.radius + (distance - from.radius) * k,
          Math.max(0.002, from.phi + (down - from.phi) * k),
          from.theta + turn * k,
        )
        .add(controls.target);
      camera.lookAt(controls.target);
      if (k < 1) return;
      controls.enabled = true;
      controls.update();
    };
  }

  /** A flight around the island from wherever the camera is, from 0 to 1. The camera stays there until `release`. */
  flight({ close, down, turn, high }: Flight): (k: number) => void {
    const { controls, camera } = this;
    const target = controls.target.clone();
    const from = new Spherical().setFromVector3(
      camera.position
        .clone()
        .sub(target)
        .setY(camera.position.y - target.y * LIFT),
    );
    const distance = this.#distance(...this.angle) * close;
    controls.enabled = false;
    return (k) => {
      controls.target.lerpVectors(target, this.#middle, k);
      controls.target.y += high * k;
      const { x, y, z } = controls.target;
      camera.position.setFromSphericalCoords(
        from.radius + (distance - from.radius) * k,
        Math.max(0.002, from.phi + (down - from.phi) * k),
        from.theta + turn * k,
      );
      camera.position.x += x;
      camera.position.y += y * LIFT;
      camera.position.z += z;
      camera.lookAt(controls.target);
    };
  }

  /** Which way around the island the camera is now. */
  get facing(): number {
    const { x, z } = this.controls.target;
    return Math.atan2(this.camera.position.x - x, this.camera.position.z - z);
  }

  /** The camera is yours again, from where it is. */
  release() {
    this.controls.enableRotate = true;
    this.controls.enabled = true;
  }

  /** The way in as a game opens: from far away, low over the clouds, from 0 to 1. */
  wayIn(): (k: number) => void {
    const { controls, camera } = this;
    const [down, around] = this.angle;
    const distance = this.#distance(down, around);
    controls.enabled = false;
    controls.maxDistance = distance * 1.25;
    const { far, low, turn, high } = OPENING;
    // A large island is further away as it is.
    const from = Math.max(this.upright ? far.upright : far.wide, distance * 0.9);
    return (k) => {
      const y = high * (1 - k);
      camera.position.setFromSphericalCoords(
        from + (distance - from) * k,
        low + (down - low) * k,
        around + turn * (1 - k),
      );
      const { x, z } = this.#middle;
      camera.position.x += x;
      camera.position.y += y * LIFT;
      camera.position.z += z;
      controls.target.set(x, y, z);
      camera.lookAt(controls.target);
      if (k < 1) return;
      controls.enabled = true;
      controls.update();
    };
  }

  /** Whether the camera is as far away as it is at home. */
  get isHome(): boolean {
    return Math.abs(this.#distance(...this.angle) / this.distance - 1) < 0.02;
  }

  /** Whether all of these can be seen now. */
  sees(places: readonly { x: number; z: number }[]): boolean {
    const { width, height, top, bottom } = this.#frame;
    return places.every(({ x, z }) => {
      const [px, py] = this.project(x, 0.1, z);
      return px > 12 && px < width - 12 && py > top && py < height - bottom;
    });
  }

  /** Goes on from the last frame; `turning` circles the island by itself. */
  update(passed: number, turning: boolean) {
    const { controls, camera } = this;
    if (!controls.enabled) return;
    const { target } = controls;
    // After a flight it looks at the island again, little by little.
    target.y = target.y < 0.01 ? 0 : target.y * Math.max(0, 1 - passed * 1.5);
    const [x, z] = [target.x - this.#middle.x, target.z - this.#middle.z];
    const out = Math.hypot(x, z);
    if (out > this.#reach) {
      const back = 1 - this.#reach / out;
      camera.position.x -= x * back;
      camera.position.z -= z * back;
      target.x -= x * back;
      target.z -= z * back;
    }
    if (turning)
      camera.position
        .sub(target)
        .applyAxisAngle(this.#point.set(0, 1, 0), passed * 0.09)
        .add(target);
    controls.update();
  }

  get distance() {
    return this.camera.position.distanceTo(this.controls.target);
  }

  dispose() {
    this.controls.dispose();
  }
}
