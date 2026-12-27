/** The light of a golden afternoon, and of the evening that falls while you choose. */
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PMREMGenerator,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import type { Clouds } from './clouds';

const SUN = [-10, 7, 6.5] as const;

interface Light {
  sun: string;
  strength: number;
  above: string;
  below: string;
  soft: number;
  exposure: number;
  /** The sky above and at the horizon. */
  sky: string;
  far: string;
  /** Clouds in the light, between, and in the shade; and what is under them. */
  clouds: readonly [string, string, string];
  under: string;
}
const GOLD: Light = {
  sun: '#ffd0a0',
  strength: 3.5,
  above: '#a5b6f0',
  below: '#b0785c',
  soft: 1,
  exposure: 0.88,
  sky: '#5a74cc',
  far: '#f3c3b4',
  clouds: ['#ffe6cb', '#eba9ae', '#7a70c0'],
  under: '#5c5cae',
};
const DUSK: Light = {
  sun: '#a9a4ff',
  strength: 1.15,
  above: '#7480d8',
  below: '#5a4170',
  soft: 0.85,
  exposure: 0.86,
  sky: '#1d2257',
  far: '#5c4c94',
  clouds: ['#a99ad8', '#5a51a0', '#25265e'],
  under: '#17184a',
};

/** Shadows reach at least this far from the middle. */
const SHADOWS = 7;

export class Lights {
  readonly sun = new DirectionalLight();
  readonly #soft = new HemisphereLight();
  readonly #fog = new Fog(GOLD.far, 24, 70);
  readonly #scene: Scene;
  readonly #renderer: WebGLRenderer;
  readonly #clouds: Clouds;
  readonly #other = new Color();
  #exposure = GOLD.exposure;

  constructor(scene: Scene, renderer: WebGLRenderer, clouds: Clouds) {
    this.#scene = scene;
    this.#renderer = renderer;
    this.#clouds = clouds;
    const room = new PMREMGenerator(renderer);
    const inside = new RoomEnvironment();
    scene.environment = room.fromScene(inside, 0.04).texture;
    inside.dispose();
    room.dispose();
    scene.fog = this.#fog;

    const { sun } = this;
    sun.position.set(...SUN).multiplyScalar(1.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.018;
    sun.shadow.bias = -0.0003;
    sun.shadow.radius = 3;
    this.reach = SHADOWS;
    clouds.uniforms.uSun.value.set(...SUN).normalize();
    scene.add(this.#soft, sun);
    this.set(0);
  }

  /** `dusk` from 0, the afternoon, to 1, the evening. */
  set(dusk: number) {
    const colour = (out: Color, of: (light: Light) => string) =>
      out.set(of(GOLD)).lerp(this.#other.set(of(DUSK)), dusk);
    const number = (of: (light: Light) => number) =>
      of(GOLD) + (of(DUSK) - of(GOLD)) * dusk;
    const { uniforms } = this.#clouds;
    colour(this.sun.color, (light) => light.sun);
    this.sun.intensity = number((light) => light.strength);
    colour(this.#soft.color, (light) => light.above);
    colour(this.#soft.groundColor, (light) => light.below);
    this.#soft.intensity = number((light) => light.soft);
    colour(this.#fog.color, (light) => light.far);
    colour(uniforms.uHi.value, (light) => light.clouds[0]);
    colour(uniforms.uMid.value, (light) => light.clouds[1]);
    colour(uniforms.uLo.value, (light) => light.clouds[2]);
    colour(uniforms.uFar.value, (light) => light.far);
    colour(uniforms.uSky.value, (light) => light.sky);
    colour(uniforms.uUnder.value, (light) => light.under);
    uniforms.uK.value = dusk;
    this.#scene.environmentIntensity = 0.3 - 0.12 * dusk;
    this.#exposure = number((light) => light.exposure);
    this.#renderer.toneMappingExposure = this.#exposure;
  }

  /** Lightning over everything, from 1, when it strikes, to 0. */
  strike(left: number) {
    const flash = left > 0.86 || (left > 0.6 && left < 0.66) ? 0.55 : 0;
    this.#renderer.toneMappingExposure =
      this.#exposure * (1 - 0.18 * Math.sin(left * Math.PI) + flash);
  }

  /** How far from the middle something throws a shadow. */
  set reach(reach: number) {
    const { camera } = this.sun.shadow;
    const far = Math.max(SHADOWS, reach);
    Object.assign(camera, {
      left: -far,
      right: far,
      top: far,
      bottom: -far,
      near: 1,
      far: 40,
    });
    camera.updateProjectionMatrix();
  }

  /** The haze begins behind the island, however far away you are. */
  haze(distance: number) {
    this.#fog.near = distance + 9;
    this.#fog.far = distance + 55;
  }

  dispose() {
    this.#scene.environment?.dispose();
    this.sun.dispose();
    this.#soft.dispose();
  }
}
