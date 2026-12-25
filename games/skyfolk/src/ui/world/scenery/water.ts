/** Water that leaps off the edge of an island and turns to mist. */
import {
  DoubleSide,
  type Group,
  InstancedMesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';

import { put } from '../garden';
import { NOISE, type Tides } from '../materials';
import type { Chance } from '../sculpt';
import { add } from './shapes';
import { VEILED, type Veil, veil } from './veil';

const FALLING = /* glsl */ `
varying vec2 v; varying float s; varying float away; uniform float uT;
void main() {
  v = uv;
  vec4 o = modelMatrix * vec4(0., 0., 0., 1.);
  s = o.x * 3.1 + o.z * 5.7;
  vec3 q = position;
  float d = 1. - uv.y;
  q.x += sin(uT * .7 + s + d * 3.) * .05 * d * d;
  vec4 e = modelViewMatrix * vec4(q, 1.);
  away = length(e.xyz);
  gl_Position = projectionMatrix * e;
}`;

/** `far` is GLSL that comes last. */
const THREADS = (far: string) => /* glsl */ `
uniform float uT, uK; varying vec2 v; varying float s; varying float away; ${NOISE}
void main() {
  float d = 1. - v.y, w = abs(v.x - .5) * 2.;
  float run = uT * 1.9 - sqrt(d + .02) * 7.5;
  float threads = n3(vec3(v.x * 15. + s, run * 1.1, s)) * .55 + n3(vec3(v.x * 34. + s, run * 2.1, 3.)) * .45;
  float patches = n3(vec3(v.x * 5. + s, run * .7, 9.));
  float edge = smoothstep(1., .62, w + (n3(vec3(s, run * 1.3, v.x * 3.)) - .5) * .5 * (.3 + d));
  float a = edge * smoothstep(0., .035, d) * mix(.95, .25 + threads, smoothstep(0., .5, d));
  // It thins out into the air on its way.
  a *= pow(1. - smoothstep(.25, 1., d + (patches - .5) * .35), 1.3);
  vec3 c = mix(vec3(.33, .62, .82), vec3(1., .985, .96), smoothstep(.28, .72, threads + d * .25));
  c = mix(c, c * vec3(.42, .5, .95) + vec3(.02, .05, .16) * threads, uK);
  gl_FragColor = vec4(c, a * .95);
  ${far}
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PUFF = /* glsl */ `
varying vec2 v; varying float a; uniform float uT;
void main() {
  v = uv * 2. - 1.;
  vec4 c = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
  float s = instanceMatrix[0][0], k = fract(uT * .09 + c.x * 1.7 + c.z * 2.3 + s * 9.);
  a = sin(k * 3.1416);
  c.y -= k * .9;
  c.x += sin(uT * .3 + c.z * 4.) * .12;
  vec4 q = viewMatrix * c;
  q.xy += position.xy * s * (.6 + k * 1.1);
  gl_Position = projectionMatrix * q;
}`;
const MIST = /* glsl */ `
uniform float uK; varying vec2 v; varying float a;
void main() {
  float soft = pow(max(0., 1. - length(v)), 1.8);
  gl_FragColor = vec4(mix(vec3(1., .93, .9), vec3(.42, .42, .78), uK), soft * a * .22);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export type Waters = ReturnType<typeof makeWaters>;

export function makeWaters({ time: uT, dusk: uK }: Tides, clouds: Veil) {
  const falling = {
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: FALLING,
  };
  return {
    near: new ShaderMaterial({
      ...falling,
      uniforms: { uT, uK },
      fragmentShader: THREADS(''),
    }),
    far: new ShaderMaterial({
      ...falling,
      uniforms: { uT, uK, ...clouds },
      fragmentShader: VEILED + THREADS(veil('away')),
    }),
    mist: new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT, uK },
      vertexShader: PUFF,
      fragmentShader: MIST,
    }),
  };
}

/** A sheet that leaps `out` and falls `deep`, as `wide` as this at the top. */
export function sheet(wide: number, deep: number, out: number): PlaneGeometry {
  const shape = new PlaneGeometry(1, 1, 6, 22);
  const points = shape.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const [x, d] = [points.getX(i), 0.5 - points.getY(i)];
    points.setXYZ(
      i,
      x * wide * (1 + 0.5 * d),
      -deep * d ** 1.25,
      out * Math.sqrt(d) + Math.cos(x * 3) * 0.05,
    );
  }
  shape.computeBoundingSphere();
  return shape;
}

/** Two sheets, one behind the other, and mist where the water ends. */
export function fall(
  group: Group,
  { near, mist }: Waters,
  { wide, deep, out, puffs }: { wide: number; deep: number; out: number; puffs: number },
  chance: Chance,
) {
  const back = add(group, sheet(wide * 1.12, deep * 0.94, out * 0.7), near);
  back.position.z = -0.03;
  back.renderOrder = 1;
  const front = add(group, sheet(wide * 0.8, deep, out), near);
  front.position.x = wide * 0.05;
  front.renderOrder = 2;
  if (puffs === 0) return;
  const cloud = new InstancedMesh(new PlaneGeometry(2, 2), mist, puffs);
  cloud.frustumCulled = false;
  cloud.renderOrder = 3;
  group.add(cloud);
  for (let i = 0; i < puffs; i++)
    put(cloud, i, (one) => {
      const d = chance(1, 0.5);
      one.position.set(
        chance(0.5, -0.5) * wide * 1.5,
        -deep * d,
        out * Math.sqrt(d) + chance(0.2, -0.2),
      );
      one.scale.setScalar(chance(0.6, 0.32) * Math.max(0.55, wide * 1.7));
    });
}
