/** What points things out: places to build, gardens that give, and a route. */
import {
  AdditiveBlending,
  type BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  type Material,
  MeshBasicMaterial,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
} from 'three';

import { put } from './garden';
import type { Tides } from './materials';
import type { Spot } from './places';
import { merge, paint } from './sculpt';

/** More than there are places to choose from on any map. */
const MOST = 240;

const framed = (outside: BufferGeometry, inside: BufferGeometry) =>
  merge(
    [paint(outside, '#7a4a1c'), paint(inside, '#ffcf6a')].map((shape) =>
      shape.index === null ? shape : shape.toNonIndexed(),
    ),
  ).rotateX(-Math.PI / 2);

const pill = (half: number, width: number) => {
  const shape = new Shape();
  shape.absarc(half, 0, width, -Math.PI / 2, Math.PI / 2);
  shape.absarc(-half, 0, width, Math.PI / 2, (Math.PI * 3) / 2);
  return new ShapeGeometry(shape, 8);
};
const bar = (half: number, width: number, edge: number) =>
  framed(pill(half + edge, width + edge), pill(half, width));

/** Shapes that lie over everything else. */
function over(shape: BufferGeometry, material: Material, order: number) {
  const mesh = new InstancedMesh(shape, material, MOST);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = order;
  return mesh;
}
const bright = () =>
  new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

export interface Mark extends Spot {
  y?: number;
  turn?: number;
  /** How large the mark is, and how wide and high its light. */
  size?: number;
  wide?: number;
  high?: number;
}

export class Markers {
  readonly group = new Group();
  readonly #rings = bright();
  readonly #gold = bright();
  readonly #ring = over(
    framed(new CircleGeometry(0.25, 28), new CircleGeometry(0.185, 28)),
    this.#rings,
    15,
  );
  readonly #bar = over(bar(0.17, 0.065, 0.035), this.#rings, 15);
  readonly #route = over(bar(0.34, 0.035, 0.025), this.#gold, 15);
  readonly #beam: InstancedMesh;

  constructor({ time }: Pick<Tides, 'time'>) {
    this.#beam = over(
      new CylinderGeometry(0.13, 0.2, 1, 20, 1, true).translate(0, 0.5, 0),
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        uniforms: { uT: time },
        vertexShader: /* glsl */ `
varying float y, s; varying vec3 n, e;
void main() {
  y = position.y;
  vec4 q = modelViewMatrix * instanceMatrix * vec4(position, 1.);
  n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  e = normalize(-q.xyz);
  s = instanceMatrix[3].x + instanceMatrix[3].z;
  gl_Position = projectionMatrix * q;
}`,
        fragmentShader: /* glsl */ `
uniform float uT; varying float y, s; varying vec3 n, e;
void main() {
  float a = pow(clamp(1. - y, 0., 1.), 1.6) * pow(clamp(abs(dot(normalize(n), normalize(e))), 0., 1.), 1.5) * (.8 + .2 * sin(uT * 2.2 + s * 3.));
  gl_FragColor = vec4(vec3(1.7, 1.05, .42) * a * .75, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      }),
      14,
    );
    this.group.add(this.#ring, this.#bar, this.#route, this.#beam);
  }

  /** Marks places to choose from. */
  places(marks: readonly Mark[], shape: 'ring' | 'bar') {
    const [shown, other] =
      shape === 'ring' ? [this.#ring, this.#bar] : [this.#bar, this.#ring];
    other.count = 0;
    this.#lay(shown, marks, ({ x, z, y = 0.14, turn = 0, size = 1 }, one) => {
      one.position.set(x, y, z);
      one.rotation.y = turn;
      one.scale.setScalar(size);
    });
    this.beams(marks);
  }

  /** Light that stands on places. */
  beams(marks: readonly Mark[]) {
    this.#lay(this.#beam, marks, ({ x, z, wide = 1, high = 1 }, one) => {
      one.position.set(x, 0.05, z);
      one.scale.set(wide, Math.max(0.001, high), wide);
    });
  }

  route(marks: readonly Mark[]) {
    this.#lay(this.#route, marks, ({ x, z, turn = 0 }, one) => {
      one.position.set(x, 0.2, z);
      one.rotation.y = turn;
    });
  }

  #lay(
    mesh: InstancedMesh,
    marks: readonly Mark[],
    how: (mark: Mark, one: Parameters<Parameters<typeof put>[2]>[0]) => void,
  ) {
    mesh.count = Math.min(MOST, marks.length);
    marks.slice(0, MOST).forEach((mark, i) => {
      put(mesh, i, (one) => how(mark, one));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** `beat` goes slowly up and down around 1. */
  shine(beat: number) {
    this.#rings.color.setScalar(1.8 * beat);
    this.#gold.color.setScalar(1.7);
  }
}
