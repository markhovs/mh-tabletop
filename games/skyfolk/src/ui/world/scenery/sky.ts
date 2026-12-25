/** High thin clouds, a low glow, and stars in the evening: seen when you look into the distance. */
import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';

import { NOISE, type Tides } from '../materials';

const DOME = /* glsl */ `
varying vec3 d;
void main() {
  d = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position * 180. + cameraPosition, 1.);
}`;

const HIGH = /* glsl */ `
varying vec3 d; uniform float uT, uK; ${NOISE}
void main() {
  vec3 q = normalize(d);
  if (q.y < .004) discard;
  vec2 p = q.xz / (q.y + .11);
  float low = smoothstep(0., .1, q.y);
  float a = n3(vec3(p * vec2(.55, 1.5) + uT * .012, 1.)) * .5 + n3(vec3(p * vec2(1.3, 3.6) + uT * .02, 4.)) * .3 + n3(vec3(p * vec2(3., 8.), 9.)) * .2;
  // Warmer on the side of the sun.
  float side = .5 + .5 * dot(normalize(q.xz), normalize(vec2(-10., 6.5)));
  vec3 c = mix(mix(vec3(1., .86, .78), vec3(1., .95, .86), side), vec3(.5, .46, .85), uK);
  float wisp = smoothstep(.46, .82, a) * low * mix(.62, .22, uK);
  float glow = exp(-q.y * 9.) * smoothstep(0., .09, q.y) * mix(.18, .5, side * side) * (1. - uK * .75);
  c = mix(c, vec3(1., .8, .58), glow / (glow + wisp + .001));
  float alpha = max(wisp, glow);
  vec3 g = floor(q * 270.);
  float star = step(.9965, h3(g)) * smoothstep(.42, .05, length(fract(q * 270.) - .5)) * (.35 + .9 * h3(g + 7.));
  star *= .6 + .4 * sin(uT * 2. + h3(g + 3.) * 40.);
  vec3 e = vec3(1., .95, .85) * star * 1.6 * uK * low;
  alpha = max(alpha, min(1., length(e)));
  c = mix(c, e / max(alpha, .001), clamp(length(e) * 2., 0., 1.));
  gl_FragColor = vec4(c, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeSky({ time, dusk }: Tides): Mesh<SphereGeometry, ShaderMaterial> {
  const sky = new Mesh(
    new SphereGeometry(1, 32, 24),
    new ShaderMaterial({
      side: BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: { uT: time, uK: dusk },
      vertexShader: DOME,
      fragmentShader: HIGH,
    }),
  );
  sky.frustumCulled = false;
  // Before the water and all else that lets it shine through.
  sky.renderOrder = -999;
  return sky;
}
