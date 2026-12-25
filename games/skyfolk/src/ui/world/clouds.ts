/**
 * A sea of clouds far below: rays marched through a drifting field of noise.
 * It is drawn small, smoothed over time, and laid behind the gardens.
 */
import {
  Color,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  WebGL3DRenderTarget,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

const STEPS = 42;
/** How many pixels are marched at most. */
const PIXELS = 300_000;

const QUAD = /* glsl */ `
varying vec2 v;
void main() { v = uv; gl_Position = vec4(position.xy, 1., 1.); }`;

/** Noise in space that repeats. Red: billowing shapes. Green: fine edges. Blue: large soft swells. */
const BAKE = /* glsl */ `
precision highp float; varying vec2 v; uniform float z;
vec3 hash(vec3 p, float w) {
  p = mod(p, w);
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}
float cells(vec3 p, float w) {
  p *= w;
  vec3 i = floor(p), f = fract(p);
  float d = 1.;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int k = -1; k < 2; k++) {
    vec3 o = vec3(x, y, k), r = o + hash(i + o, w) - f;
    d = min(d, dot(r, r));
  }
  return 1. - sqrt(d);
}
float swell(vec3 p, float w) {
  p *= w;
  vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  float s = 0.;
  for (int n = 0; n < 8; n++) {
    vec3 o = vec3(n & 1, (n >> 1) & 1, (n >> 2) & 1), g = hash(i + o, w) * 2. - 1., k = mix(1. - u, u, o);
    s += dot(g, f - o) * k.x * k.y * k.z;
  }
  return s;
}
void main() {
  vec3 p = vec3(v, z);
  float soft = .5 + swell(p, 3.) * .75 + swell(p, 6.) * .38 + swell(p, 12.) * .19;
  float round = cells(p, 4.) * .6 + cells(p, 8.) * .27 + cells(p, 16.) * .13;
  float fine = cells(p, 10.) * .55 + cells(p, 20.) * .3 + cells(p, 40.) * .15;
  gl_FragColor = vec4(clamp(mix(soft, round, .62), 0., 1.), clamp(fine, 0., 1.), clamp(.5 + swell(p, 2.) * .8 + swell(p, 5.) * .4, 0., 1.), 1.);
}`;

const MARCH = /* glsl */ `
precision highp float; precision highp sampler3D;
varying vec2 v; uniform sampler3D uN; uniform sampler2D uPast;
uniform mat4 uInv, uWas;
uniform vec3 uEye, uSun, uHi, uMid, uLo, uUnder, uFar, uSky, uTint;
uniform float uT, uK, uKeep, uFrame; uniform vec2 uSize;
const float TOP = -.7, LOW = -5.4;
float landAt(vec3 p) { vec2 q = p.xz + uT * vec2(.055, .022); return texture(uN, vec3(q * .021, .37).xzy).b; }
float dens(vec3 p, float detail, float land) {
  float r = length(p.xz), h = (p.y - LOW) / (TOP - LOW);
  if (h < 0. || h > 1.) return 0.;
  vec3 q = p; q.xz += uT * vec2(.055, .022);
  // Low under the gardens, higher further out.
  float far = smoothstep(6., 15., r), roof = mix(.74, 1., far);
  h /= roof; if (h > 1.) return 0.;
  float d = texture(uN, q * vec3(.085, .1, .085)).r + (land - .42) * .62;
  d -= mix(.2, .74, pow(h, 1.25));
  d *= smoothstep(0., .1, h);
  if (d <= 0.) return 0.;
  if (detail > 0.) { float e = texture(uN, q * .3 + vec3(0., -uT * .006, 0.)).g; d -= (1. - e) * .36 * (1. - smoothstep(0., .6, d)); }
  return max(d, 0.);
}
void main() {
  // A quarter of the blocks is worked out afresh each frame; the rest follow their own depth into the last picture.
  vec4 far = uInv * vec4(v * 2. - 1., 1., 1.); vec3 dir = normalize(far.xyz / far.w - uEye);
  vec4 old = texture(uPast, v); vec2 cell = mod(floor(gl_FragCoord.xy / 4.), 2.); float turn = cell.x + cell.y * 2.;
  if (uKeep > 0. && abs(turn - mod(uFrame, 4.)) > .5) {
    vec4 a = uWas * vec4(uEye + dir * old.a, 1.); vec2 b = a.xy / a.w * .5 + .5;
    if (all(greaterThan(b, vec2(0.))) && all(lessThan(b, vec2(1.)))) { vec4 past = texture(uPast, b); gl_FragColor = vec4(past.rgb * uTint, past.a); return; }
  }
  vec3 back = mix(uFar, uSky, smoothstep(-.02, .5, dir.y)), col = vec3(0.); float through = 1., seen = 0., mass = 0., floorAt = 60.;
  if (dir.y < -.015) {
    float t0 = max(0., (TOP - uEye.y) / dir.y), t1 = (LOW - uEye.y) / dir.y, len = min(t1 - t0, 26.);
    back = mix(uUnder, uFar, smoothstep(26., 78., t1)); floorAt = min(t0 + len, 60.);
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uFrame, vec2(.06711056, .00583715))));
    float dt = len / float(STEPS), t = t0 + dt * jit;
    for (int i = 0; i < STEPS && through > .02; i++, t += dt) {
      vec3 p = uEye + dir * t; float land = landAt(p), d = dens(p, 1., land); if (d <= 0.) continue;
      float a = 1. - exp(-d * 48. * dt), l = 0., s = .15;
      for (int k = 0; k < 4; k++) { l += dens(p + uSun * s, 0., land) * s; s *= 1.95; }
      float h = clamp((p.y - LOW) / (TOP - LOW), 0., 1.), lit = exp(-l * 7.) * .78 + exp(-l * 1.3) * .22;
      // The gardens' own shadow.
      vec3 g = p + uSun * (-p.y / max(uSun.y, .15)); lit *= mix(.42, 1., smoothstep(3.6, 6.4, length(g.xz)));
      float edge = pow(clamp(dot(dir, uSun) * .5 + .5, 0., 1.), 6.) * exp(-l * 1.6) * (1. - smoothstep(0., .3, d));
      float amb = h * .95 + .05;
      vec3 c = mix(uLo, uMid, smoothstep(.12, .86, amb * .72 + lit * .5));
      c = mix(c, uHi, smoothstep(.1, .62, lit * (.55 + .45 * h))) + uHi * edge * .35;
      // Lantern light in the evening.
      c += vec3(1., .5, .2) * uK * .34 * exp(-dot(p.xz, p.xz) / 26.) * h;
      c = mix(c, uFar, smoothstep(24., 74., t));
      col += through * a * c; seen += through * a * t; mass += through * a; through *= 1. - a;
    }
  }
  col += back * through;
  // Where there is no cloud, the depth goes on to the lowest ones, or the edges of a gap tear as the eye moves.
  float depth = (seen + floorAt * through) / (mass + through);
  vec4 was = uWas * vec4(uEye + dir * depth, 1.); vec2 w = was.xy / was.w * .5 + .5;
  float keep = all(greaterThan(w, vec2(0.))) && all(lessThan(w, vec2(1.))) ? uKeep : 0.;
  gl_FragColor = vec4(mix(col, texture(uPast, w).rgb * uTint, keep), depth);
}`;

/** What is left without the marching: the same air, for whatever can't draw clouds. */
const HAZE = /* glsl */ `
precision highp float; varying vec2 v;
uniform mat4 uInv; uniform vec3 uEye, uMid, uUnder, uFar, uSky;
void main() {
  vec4 far = uInv * vec4(v * 2. - 1., 1., 1.); vec3 dir = normalize(far.xyz / far.w - uEye);
  vec3 low = mix(uFar, mix(uMid, uUnder, smoothstep(.3, 1., -dir.y)), smoothstep(0., .4, -dir.y));
  gl_FragColor = vec4(dir.y < 0. ? low : mix(uFar, uSky, smoothstep(0., .5, dir.y)), 1.);
}`;

const SHOW = /* glsl */ `
precision highp float; varying vec2 v; uniform sampler2D uC; uniform vec2 uSize;
void main() {
  vec2 e = .5 / uSize;
  gl_FragColor = vec4((texture(uC, v + e).rgb + texture(uC, v - e).rgb + texture(uC, v + vec2(e.x, -e.y)).rgb + texture(uC, v + vec2(-e.x, e.y)).rgb) * .25, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

const FLAT = { depthTest: false, depthWrite: false, vertexShader: QUAD };
const colour = () => ({ value: new Color() });

export class Clouds {
  readonly mesh: Mesh;
  readonly uniforms = {
    uN: { value: null as Texture | null },
    uPast: { value: null as Texture | null },
    uInv: { value: new Matrix4() },
    uWas: { value: new Matrix4() },
    uEye: { value: new Vector3() },
    /** How the light has changed since the last picture, so that what is kept of it still fits. */
    uTint: { value: new Vector3(1, 1, 1) },
    uSun: { value: new Vector3(0, 1, 0) },
    uHi: colour(),
    uMid: colour(),
    uLo: colour(),
    uUnder: colour(),
    uFar: colour(),
    uSky: colour(),
    uT: { value: 0 },
    uK: { value: 0 },
    uKeep: { value: 0 },
    uFrame: { value: 0 },
    uSize: { value: new Vector2() },
  };
  /** What was drawn last; its alpha is how far away the clouds are. */
  readonly picture = { value: null as Texture | null };
  /** Nothing drawn before can be used again. */
  fresh = true;
  /** The light of the last picture. */
  readonly #light = new Color();
  #plain = false;
  #frame = 0;
  readonly #renderer: WebGLRenderer;
  readonly #eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly #plane = new PlaneGeometry(2, 2);
  readonly #scene = new Scene();
  readonly #noise: WebGL3DRenderTarget;
  readonly #march: ShaderMaterial;
  readonly #haze: ShaderMaterial;
  readonly #show: ShaderMaterial;
  readonly #quad: Mesh;
  #now = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
  #past = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });

  /** `fine` is how many points of noise there are each way. */
  constructor(renderer: WebGLRenderer, fine: number) {
    this.#renderer = renderer;
    this.#noise = new WebGL3DRenderTarget(fine, fine, fine, { depthBuffer: false });
    const { texture } = this.#noise;
    texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
    texture.minFilter = texture.magFilter = LinearFilter;
    this.uniforms.uN.value = texture;

    const layer = { value: 0 };
    const bake = new ShaderMaterial({
      ...FLAT,
      uniforms: { z: layer },
      fragmentShader: BAKE,
    });
    this.#quad = new Mesh(this.#plane, bake);
    this.#quad.frustumCulled = false;
    this.#scene.add(this.#quad);
    for (let i = 0; i < fine; i++) {
      layer.value = (i + 0.5) / fine;
      renderer.setRenderTarget(this.#noise, i);
      renderer.render(this.#scene, this.#eye);
    }
    renderer.setRenderTarget(null);
    bake.dispose();

    this.#march = new ShaderMaterial({
      ...FLAT,
      uniforms: this.uniforms,
      fragmentShader: MARCH,
      defines: { STEPS },
    });
    this.#haze = new ShaderMaterial({
      ...FLAT,
      uniforms: this.uniforms,
      fragmentShader: HAZE,
    });
    this.#quad.material = this.#march;
    this.#show = new ShaderMaterial({
      ...FLAT,
      uniforms: { uC: this.picture, uSize: this.uniforms.uSize },
      fragmentShader: SHOW,
    });
    this.mesh = new Mesh(this.#plane, this.#show);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  /** The noise, for the storm. */
  get noise() {
    return this.uniforms.uN;
  }

  /** Only the air, without clouds. */
  set plain(plain: boolean) {
    this.#plain = plain;
    this.#quad.material = plain ? this.#haze : this.#march;
    this.fresh = true;
  }

  size(width: number, height: number) {
    const k = Math.min(1, Math.sqrt(PIXELS / (width * height)));
    const [w, h] = [
      Math.max(1, Math.round(width * k)),
      Math.max(1, Math.round(height * k)),
    ];
    this.#now.setSize(w, h);
    this.#past.setSize(w, h);
    this.uniforms.uSize.value.set(w, h);
    this.fresh = true;
  }

  /** `moving`: the camera or the light changes, so lean less on earlier frames. */
  draw(camera: PerspectiveCamera, seconds: number, moving: boolean) {
    const { uniforms: u } = this;
    camera.updateMatrixWorld();
    const sees = new Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    const { r, g, b } = this.#light;
    const light = this.#light
      .copy(u.uHi.value)
      .add(u.uMid.value)
      .add(u.uLo.value)
      .add(u.uUnder.value);
    u.uTint.value.set(light.r / r, light.g / g, light.b / b);
    if (this.fresh) {
      u.uWas.value.copy(sees);
      u.uTint.value.set(1, 1, 1);
    }
    u.uInv.value.copy(sees).invert();
    u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    u.uT.value = seconds;
    this.#frame = (this.#frame + 1) % 64;
    u.uFrame.value = this.#frame;
    u.uKeep.value = this.fresh || this.#plain ? 0 : moving ? 0.5 : 0.8;
    u.uPast.value = this.#past.texture;
    const before = this.#renderer.getRenderTarget();
    this.#renderer.setRenderTarget(this.#now);
    this.#renderer.render(this.#scene, this.#eye);
    this.#renderer.setRenderTarget(before);
    u.uWas.value.copy(sees);
    this.picture.value = this.#now.texture;
    [this.#now, this.#past] = [this.#past, this.#now];
    this.fresh = false;
  }

  dispose() {
    for (const thing of [
      this.#noise,
      this.#now,
      this.#past,
      this.#plane,
      this.#march,
      this.#haze,
      this.#show,
    ])
      thing.dispose();
  }
}
