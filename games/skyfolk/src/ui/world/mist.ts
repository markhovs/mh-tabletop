/** A cloud over a garden that nobody has seen yet. */
import {
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three';

import type { Clouds } from './clouds';
import type { Tides } from './materials';
import type { Spot } from './places';
import { ball } from './sculpt';

/** How often the light is looked up on the way through; without a graphics card, seldom. */
const STEPS = { fast: 14, slow: 5 };

const VERTEX = /* glsl */ `
varying vec3 at, eye, middle;
void main() {
  at = position;
  middle = (modelMatrix * vec4(0., 0., 0., 1.)).xyz;
  eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const FRAGMENT = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uN;
uniform float uT, uGo;
uniform vec3 uHi, uMid, uLo;
varying vec3 at, eye, middle;
float thick(vec3 p) {
  vec3 w = p + middle * .37 + vec3(uT * .02, 0., 0.);
  float n = texture(uN, w * vec3(.33, .2, .33)).r, f = texture(uN, w * .9).g;
  return clamp((1. - length(p)) * 2.9 + (n - .6) * 3. - (1. - f) * .6 - uGo * 4., 0., 1.);
}
void main() {
  vec3 way = normalize(at - eye);
  float b = dot(at, way);
  float deep = sqrt(max(b * b - dot(at, at) + 1., 0.));
  float each = max(deep - b, 0.) / float(STEPS), left = 1.;
  float start = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
  vec3 light = vec3(0.);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = at + way * each * (float(i) + start);
    float a = thick(p);
    if (a <= 0.) continue;
    a = 1. - exp(-a * 20. * each);
    float sun = exp(-thick(p + vec3(-.14, .2, .1)) * 2.4);
    vec3 colour = mix(mix(uLo, uMid, .55), mix(uMid, uHi, .8), sun * smoothstep(-.7, .5, p.y));
    light += left * a * colour * 1.08;
    left *= 1. - a;
    if (left < .02) break;
  }
  gl_FragColor = vec4(light, 1. - left);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** One of them, lit like the clouds below. */
export class Mist {
  readonly mesh: Mesh<ReturnType<typeof ball>, ShaderMaterial>;
  readonly #gone = { value: 0 };

  constructor(
    { x, z }: Spot,
    { uniforms: { uN, uHi, uMid, uLo } }: Clouds,
    { time }: Pick<Tides, 'time'>,
    slow: boolean,
  ) {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      defines: { STEPS: slow ? STEPS.slow : STEPS.fast },
      uniforms: { uT: time, uN, uHi, uMid, uLo, uGo: this.#gone },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.mesh = new Mesh(ball(1, 3), material);
    this.mesh.scale.set(1.16, 0.52, 1.16);
    this.mesh.position.set(x, 0.06, z);
    this.mesh.renderOrder = 5;
  }

  /** From 0 to 1, how much of it the wind has carried off. */
  set gone(k: number) {
    this.#gone.value = k;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
