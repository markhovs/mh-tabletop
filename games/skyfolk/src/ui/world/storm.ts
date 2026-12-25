/** The storm: a thundercloud with rain, now and then lit from inside. */
import {
  type Color,
  CustomBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  type IUniform,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  type Texture,
} from 'three';

import type { Tick } from './garden';
import { NOISE, type Tides } from './materials';
import { ball, limb, merge, vec } from './sculpt';

const CLOUD = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uN; uniform float uT, uK; varying vec3 q, e;${NOISE}
float d3(vec3 p) {
  float r = length(p * vec3(1., p.y < 0. ? 1.75 : 1., 1.));
  float c = cos(r * 2.4 - uT * .35), s = sin(r * 2.4 - uT * .35);
  vec3 w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  float n = texture(uN, w * vec3(.3, .24, .3) + vec3(.3, -uT * .012, 0.)).r;
  float f = texture(uN, w * .8 + vec3(0., -uT * .03, 0.)).g;
  return clamp((1. - r) * 2.6 + (n - .66) * 3.2 - (1. - f) * .6, 0., 1.);
}
void main() {
  vec3 d = normalize(q - e);
  float b = dot(q, d), h = sqrt(max(b * b - dot(q, q) + 1., 0.)), len = max(-b + h, 0.), dt = len / 22., T = 1.;
  vec3 c = vec3(0.);
  float z = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
  float f = step(.93, h3(vec3(floor(uT * 7.), 2., 1.))) * step(.62, h3(vec3(floor(uT * .9), 5., 1.)));
  vec3 at = vec3(h3(vec3(floor(uT * .9), 1., 1.)) - .5, -.1, h3(vec3(floor(uT * .9), 3., 1.)) - .5);
  for (int i = 0; i < 22; i++) {
    vec3 p = q + d * dt * (float(i) + z);
    float a = d3(p);
    if (a <= 0.) continue;
    a = 1. - exp(-a * 24. * dt);
    float l = exp(-(d3(p + vec3(-.07, .12, .06)) + d3(p + vec3(-.18, .3, .14))) * 1.6);
    vec3 k = mix(vec3(.01, .01, .035), mix(vec3(.3, .25, .38), vec3(.22, .2, .42), uK), l * smoothstep(-.55, .6, p.y));
    k += vec3(.75, .8, 1.) * f * exp(-dot(p - at, p - at) * 7.) * 1.6;
    c += T * a * k;
    T *= 1. - a;
    if (T < .02) break;
  }
  gl_FragColor = vec4(c, 1. - T);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

const RAIN = /* glsl */ `
uniform float uT; varying vec2 v;${NOISE}
void main() {
  float n = n3(vec3(v.x * 70., v.y * 2.2 + uT * 3.4, 1.));
  gl_FragColor = vec4(.62, .7, .95, smoothstep(.62, .9, n) * smoothstep(0., .25, v.y) * smoothstep(1., .8, v.y) * .55);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export function makeStorm(
  { time, dusk }: Tides,
  noise: IUniform<Texture | null>,
): { group: Group; tick: Tick } {
  const group = new Group();
  const cloud = new Mesh(
    ball(1, 3),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      uniforms: { uT: time, uN: noise, uK: dusk },
      vertexShader: /* glsl */ `
varying vec3 q, e;
void main() {
  q = position;
  e = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
      fragmentShader: CLOUD,
    }),
  );
  cloud.scale.set(1.02, 0.66, 1.02);
  cloud.renderOrder = 5;

  const rain = new Mesh(
    merge([0.24, 0.42].map((r) => new CylinderGeometry(r, r * 1.06, 0.8, 26, 1, true))),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { uT: time },
      vertexShader: /* glsl */ `
varying vec2 v;
void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: RAIN,
    }),
  );
  rain.position.y = 0.42;
  rain.renderOrder = 4;

  const light = new MeshBasicMaterial({ color: '#cfd8ff' });
  (light.color as Color).multiplyScalar(2);
  const bolt = new Mesh(
    limb(
      [
        vec(),
        vec(0.05, -0.16, 0.02),
        vec(-0.03, -0.3),
        vec(0.04, -0.5, 0.02),
        vec(0, -0.8),
      ],
      0.012,
      0.003,
      '#dfe6ff',
      4,
      12,
    ),
    light,
  );
  bolt.position.y = 0.7;
  bolt.visible = false;
  group.add(cloud, rain, bolt);
  group.scale.setScalar(0.8);
  return {
    group,
    tick(seconds) {
      cloud.position.y = 0.92 + Math.sin(seconds * 0.7) * 0.025;
      const flash = Math.floor(seconds * 9);
      bolt.visible = Math.abs(Math.sin(flash * 91.7)) > 0.975;
      bolt.rotation.y = flash;
    },
  };
}
