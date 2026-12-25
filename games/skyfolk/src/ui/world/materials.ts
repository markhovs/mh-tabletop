/** What the gardens are made of: painted land, leaves, amber, crystal, silk and water. */
import {
  type Color,
  DoubleSide,
  type IUniform,
  type Material,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  ShaderMaterial,
} from 'three';

/** Smooth noise in space: `h3` for a random number, `n3` for soft patches. */
export const NOISE = /* glsl */ `
float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}`;

const WHERE = /* glsl */ `
{
  vec4 q = vec4(transformed, 1.);
  vec3 r = normal;
  #ifdef USE_INSTANCING
  q = instanceMatrix * q;
  r = mat3(instanceMatrix) * r;
  #endif
  wP = (modelMatrix * q).xyz - vec3(0., uS, 0.);
  wN = normalize(mat3(modelMatrix) * r);
}`;

interface Look {
  /** GLSL that changes `diffuseColor`, the normal, or what shines by itself. */
  colour?: string;
  normal?: string;
  glow?: string;
  /** A number from 0 to 1 the shader knows as `uP`. */
  power?: IUniform<number>;
}

/** A standard material with a few lines of its own. */
function painted(
  { time, sunk }: Pick<Tides, 'time' | 'sunk'>,
  options: MeshStandardMaterialParameters,
  { colour = '', normal = '', glow = '', power }: Look = {},
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    ...options,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uT: time, uS: sunk, ...(power && { uP: power }) });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uS; varying vec3 wP; varying vec3 wN;',
      )
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WHERE}`);
    const known = `uniform float uT; ${power ? 'uniform float uP;' : ''} varying vec3 wP; varying vec3 wN;`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${known}${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${normal}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${glow}`,
      );
  };
  const key = [colour, normal, glow].join();
  material.customProgramCacheKey = () => key;
  return material;
}

/** Brushed on by hand: darker below, lighter where the sun lies. */
const WASH = /* glsl */ `
float up = normalize(wN).y, g = n3(wP * 24.) * .6 + n3(wP * 58.) * .4;
diffuseColor.rgb *= mix(.5, 1.05, smoothstep(-.4, .7, up + (g - .5) * .5));
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.2 + .05, smoothstep(.55, .95, up) * smoothstep(.5, .75, g) * .6);`;
const GRAIN = /* glsl */ `
normal = normalize(normal + (vec3(n3(wP * 52.), n3(wP * 52. + 9.), n3(wP * 52. + 21.)) - .5) * .2);`;

/** Numbers all materials share, which the world turns. */
export interface Tides {
  /** Seconds, for all that sways and flows. */
  time: IUniform<number>;
  /** 0 by day, 1 in the evening. */
  dusk: IUniform<number>;
  /** How high a blow has the island now: what is painted on it moves with it. */
  sunk: IUniform<number>;
}

export type Materials = ReturnType<typeof makeMaterials>;

export function makeMaterials(tides: Tides) {
  const { time, dusk } = tides;
  return {
    land: painted(tides, {}, { colour: WASH, normal: GRAIN }),
    /** Bridges and homes; their lanterns wake in the evening. */
    piece: painted(
      tides,
      { roughness: 0.6 },
      {
        colour: WASH,
        normal: GRAIN,
        glow: /* glsl */ `
float lamp = step(.95, vColor.r) * step(.7, vColor.g) * step(vColor.b, .42);
totalEmissiveRadiance += vec3(1., .62, .24) * lamp * (.35 + 2.6 * uP);`,
        power: dusk,
      },
    ),
    leaf: painted(
      tides,
      { side: DoubleSide, roughness: 0.85 },
      {
        colour: 'diffuseColor.rgb *= .82 + .36 * n3(wP * 9.);',
        glow: 'totalEmissiveRadiance += diffuseColor.rgb * .1;',
      },
    ),
    amber: painted(
      tides,
      { roughness: 0.16 },
      {
        glow: /* glsl */ `
float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.6);
totalEmissiveRadiance += vec3(1., .42, .05) * (.1 + .3 * (1. - fr) * (.75 + .25 * sin(uT * 1.3 + wP.x * 6.)));`,
      },
    ),
    crystal: painted(
      tides,
      { roughness: 0.1, metalness: 0.05, flatShading: true },
      {
        colour: 'diffuseColor.rgb *= .8 + .4 * n3(wP * 5.);',
        glow: /* glsl */ `
float b = fract(wP.y * .45 - uT * .09 + wP.x * .12);
float gl = smoothstep(.86, .95, b) * smoothstep(1., .95, b);
float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.);
totalEmissiveRadiance += vec3(.55, .95, .95) * (gl * .5 + fr * .35) + vec3(.1, .4, .45) * .12;`,
      },
    ),
    wing: painted(
      tides,
      { side: DoubleSide, roughness: 0.7 },
      {
        glow: 'totalEmissiveRadiance += diffuseColor.rgb * (.42 + uP * .6);',
        power: dusk,
      },
    ),
    silk: painted(
      tides,
      { roughness: 0.4 },
      { glow: 'totalEmissiveRadiance += diffuseColor.rgb * .1;' },
    ),
    water: new MeshStandardMaterial({
      color: '#7fd0e4',
      roughness: 0.1,
      metalness: 0.1,
    }),
    /** Water on its way down. */
    fall: new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { uT: time },
      vertexShader: /* glsl */ `
varying vec2 v;
void main() {
  v = uv;
  vec3 q = position;
  q.z += .22 * sin((1. - uv.y) * 1.57);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.);
}`,
      fragmentShader: /* glsl */ `
uniform float uT; varying vec2 v;${NOISE}
void main() {
  float n = n3(vec3(v.x * 11., v.y * 5. + uT * 2.6, 1.));
  float a = smoothstep(0., .18, v.x) * smoothstep(1., .82, v.x) * smoothstep(0., .5, v.y);
  gl_FragColor = vec4(mix(vec3(.4, .68, .82), vec3(.95), n), a * (.4 + .5 * n));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
  } satisfies Record<string, Material>;
}

/** Where a colour lies between two others. */
export const between = (out: Color, from: Color, to: Color, k: number) =>
  out.copy(from).lerp(to, k);
