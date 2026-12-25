/** A whale of the sky, with stars on its skin that wake in the evening. */
import {
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  MeshStandardMaterial,
} from 'three';

import type { Tick } from '../garden';
import { NOISE, type Tides } from '../materials';
import { paint, turned } from '../sculpt';
import { type Course, whaleAt } from './courses';
import { add, fin, join, mirrored, type Point } from './shapes';

/** Half as wide, and how far along, from the nose to the tail. */
const BODY = [
  [0, 1.62],
  [0.2, 1.55],
  [0.4, 1.3],
  [0.52, 0.85],
  [0.56, 0.3],
  [0.5, -0.4],
  [0.36, -1.1],
  [0.2, -1.8],
  [0.09, -2.4],
  [0.03, -2.7],
] as const;
/** The leading and the trailing edge of each. */
const FLIPPER: readonly [Point[], Point[]] = [
  [
    [0.42, -0.12, 0.95],
    [0.85, -0.16, 0.75],
    [1.3, -0.14, 0.35],
    [1.72, -0.08, -0.2],
  ],
  [
    [0.42, -0.14, 0.4],
    [0.8, -0.18, 0.28],
    [1.18, -0.14, 0.02],
    [1.66, -0.08, -0.26],
  ],
];
const FLUKE: readonly [Point[], Point[]] = [
  [
    [0, 0, -2.35],
    [0.35, 0.02, -2.6],
    [0.72, 0.05, -2.95],
    [1, 0.08, -3.32],
  ],
  [
    [0, 0, -2.85],
    [0.3, 0.02, -2.95],
    [0.64, 0.05, -3.14],
    [0.96, 0.08, -3.36],
  ],
];
const BACK_FIN: readonly [Point[], Point[]] = [
  [
    [0, 0.4, -0.75],
    [0, 0.62, -1.2],
  ],
  [
    [0, 0.3, -1.2],
    [0, 0.6, -1.26],
  ],
];
const [BACK, FLANK, BELLY] = ['#4a63ab', '#7b95d0', '#fbe9e4'];

const SWIM = /* glsl */ `
lp = position;
float tail = smoothstep(.4, -2.6, position.z);
float flipper = smoothstep(.45, 1.5, abs(position.x)) * step(-1.2, position.z);
transformed.y += sin(uT * .9 + position.z * .8) * .34 * tail * tail;
transformed.y += sin(uT * .9 - 1.2 - abs(position.x) * .7) * .42 * flipper;`;
const STARS = /* glsl */ `
float star = smoothstep(.84, .9, n3(lp * 11.)) * step(-.15, lp.y);
float line = smoothstep(.05, 0., abs(lp.y - .06 - .05 * sin(lp.z * 3.))) * step(.12, abs(lp.x));
float beat = .75 + .25 * sin(uT * 1.7 + lp.z * 3.);
totalEmissiveRadiance += vec3(.55, .9, 1.) * (star * (.35 + 1.6 * uK) + line * (.12 + uK)) * beat;
totalEmissiveRadiance += diffuseColor.rgb * .08;`;

export function makeSkin({ time, dusk }: Tides): MeshStandardMaterial {
  const skin = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    side: DoubleSide,
  });
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uT: time, uK: dusk });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uT; varying vec3 lp;',
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWIM}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uT, uK; varying vec3 lp; ${NOISE}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${STARS}`,
      );
  };
  skin.customProgramCacheKey = () => 'whale';
  return skin;
}

function body(): BufferGeometry {
  const shape = turned(BODY, 28).rotateX(Math.PI / 2);
  const points = shape.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    points.setY(i, y * (y < 0 ? 0.72 : 0.82));
  }
  const painted = paint(shape, FLANK);
  const at = painted.getAttribute('position');
  const colours = painted.getAttribute('color');
  const colour = new Color();
  const [back, flank, belly] = [new Color(BACK), new Color(FLANK), new Color(BELLY)];
  for (let i = 0; i < at.count; i++) {
    const [y, z] = [at.getY(i), at.getZ(i)];
    colour.copy(flank).lerp(back, Math.max(0, Math.min(1, y * 3)));
    if (y < -0.08)
      colour.lerp(belly, Math.min(1, (-0.08 - y) * 7) * (z > -1.4 ? 1 : 0.3));
    colours.setXYZ(i, colour.r, colour.g, colour.b);
  }
  return painted;
}

/** How the whale crosses the sky behind the island, from the left to the right, at the end of a game. */
const HONOUR = {
  lasts: 8.5,
  wide: { across: 25, back: 10, nearer: 9, high: 2.3, size: 1.35 },
  upright: { across: 13.75, back: 9, nearer: 13, high: 5.2, size: 0.95 },
};

/** The whale comes to honour the winner, as seen from `around` the island. */
export function honour(
  parent: Group,
  tides: Tides,
  around: number,
  upright: boolean,
  started: number,
): Tick {
  const { group } = makeWhale(makeSkin(tides));
  parent.add(group);
  const { across, back, nearer, high, size } = upright ? HONOUR.upright : HONOUR.wide;
  group.scale.setScalar(size);
  const [sin, cos] = [Math.sin(around), Math.cos(around)];
  const at = (k: number) => {
    const [right, away] = [across * (k - 0.52), back - nearer * k];
    return {
      x: cos * right - sin * away,
      y: 1.2 + Math.sin(Math.min(1, k) * Math.PI * 0.85) * high,
      z: -sin * right - cos * away,
    };
  };
  return (seconds) => {
    const k = 0.1 + (seconds - started) / HONOUR.lasts;
    group.visible = k < 1.5;
    if (!group.visible) return;
    const [now, next] = [at(k), at(k + 0.01)];
    const [dx, dy, dz] = [next.x - now.x, next.y - now.y, next.z - now.z];
    group.position.set(now.x, now.y, now.z);
    group.rotation.set(
      -Math.atan2(dy, Math.hypot(dx, dz)),
      Math.atan2(dx, dz),
      0.22 + Math.sin(seconds * 0.6) * 0.12,
      'YXZ',
    );
  };
}

export function makeWhale(skin: MeshStandardMaterial) {
  const group = new Group();
  const fins = [FLIPPER, FLUKE].flatMap(([leading, trailing]) => [
    fin(leading, trailing, BACK, FLANK),
    fin(mirrored(leading), mirrored(trailing), BACK, FLANK),
  ]);
  const whale = add(
    group,
    join([body(), ...fins, fin(...BACK_FIN, BACK, FLANK)], 1),
    skin,
  );
  // It swims further than its shape knows.
  whale.frustumCulled = false;
  const FIT = { wide: 1.1, narrow: 0.9, upright: 0.8 };
  return {
    group,
    swim(
      course: Course,
      passed: number,
      seconds: number,
      dip: (x: number, z: number) => number,
    ) {
      const { x, y, z, heading, pitch } = whaleAt(course, passed);
      group.position.set(x, y - dip(x, z), z);
      group.rotation.set(pitch, heading, 0.2 + Math.sin(seconds * 0.5) * 0.1, 'YXZ');
      group.scale.setScalar(FIT[course.room]);
    },
  };
}
