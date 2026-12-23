/** The planet outside the window, drawn by the graphics card as it slowly turns. */

const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}';

const FRAGMENT = `precision highp float;
uniform vec2 size;
uniform float time;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
    f.y);
}

float clouds(vec2 p) {
  float part = .5, sum = 0.;
  for (int i = 0; i < 5; i++) {
    sum += part * noise(p);
    p = p * 2.03 + 3.7;
    part *= .5;
  }
  return sum;
}

const float RADIUS = .72;
const float TILT = .42;

void main() {
  vec2 u = (gl_FragCoord.xy - .5 * size) / size.y * 2.;

  // Dust far away, and three layers of stars.
  vec3 c = vec3(.012, .014, .035);
  c += vec3(.12, .05, .13) * pow(clouds(u * 1.3 + 4.), 3.) * 1.6;
  c += vec3(.03, .06, .14) * pow(clouds(u * 1.9 - 2.), 2.);
  for (int k = 0; k < 3; k++) {
    vec2 g = u * (26. + float(k) * 22.) + float(k) * 7.;
    vec2 id = floor(g);
    float q = hash(id);
    vec2 at = vec2(hash(id + 3.), hash(id + 9.)) * .6 + .2;
    float near = smoothstep(.09, .0, length(fract(g) - at)) * step(.86, q);
    float twinkle = .45 + .55 * sin(time * (.6 + q * 2.) + q * 60.) * .5 + .3;
    c += vec3(.9, .93, 1.) * near * twinkle;
  }

  // The ring, which passes behind the planet and in front of it.
  vec2 p = u - vec2(.34, -.2);
  float d = length(p);
  mat2 tilt = mat2(cos(TILT), -sin(TILT), sin(TILT), cos(TILT));
  vec2 e = tilt * p;
  float across = length(e * vec2(1., 5.2));
  float ring = smoothstep(.95, 1., across) * smoothstep(1.52, 1.42, across);
  ring *= .35 + .65 * noise(vec2(across * 46., 1.));
  ring *= 1. - .8 * smoothstep(.02, .0, abs(across - 1.24) - .012);
  float front = step(e.y, 0.);

  vec3 light = normalize(vec3(-.72, .5, .52));
  if (d < RADIUS) {
    vec3 n = vec3(p / RADIUS, sqrt(max(0., 1. - dot(p, p) / (RADIUS * RADIUS))));
    vec3 q = vec3(tilt * n.xy, n.z);
    float lat = asin(clamp(q.y, -1., 1.));
    float lon = atan(q.x, q.z) + time * .018;
    vec2 m = vec2(lon * 2.2, lat * 5.);
    float w = clouds(m * vec2(1.6, 1.) + vec2(0., clouds(m * 1.3) * 1.7));
    float band = lat * 7.5 + w * 1.7;
    vec3 a = mix(vec3(.86, .36, .27), vec3(.97, .77, .6), .5 + .5 * sin(band * 1.7));
    a = mix(a, vec3(.55, .2, .26), smoothstep(.55, .95, .5 + .5 * sin(band * 3.1 + 1.)) * .7);
    a = mix(a, vec3(1., .88, .76), smoothstep(.62, .8, w) * .5);
    vec2 storm = vec2(mod(lon + 3.14159, 6.28318) - 3.6, lat + .28) * vec2(1., 1.9);
    a = mix(a, vec3(.98, .83, .7), smoothstep(.33, .2, length(storm)) * .8);
    float lit = max(0., dot(n, light));
    float shadow = smoothstep(.0, .05, abs(e.y + .13) - .02);
    c = a * (pow(lit, .8) * 1.25) * (.55 + .45 * shadow) + vec3(.02, .012, .03);
    c += vec3(1., .55, .4) * pow(1. - n.z, 3.) * (.12 + lit * .95);
  } else {
    float glow = max(.0, .45 + dot(normalize(p), light.xy));
    c += vec3(1., .45, .32) * exp(-(d - RADIUS) * 17.) * .42 * glow;
  }
  if (d >= RADIUS || front > .5) {
    float seen = clamp(ring * .85, 0., 1.) * (d < RADIUS ? .95 : 1.);
    c = mix(c, c * .35 + vec3(.95, .72, .6) * ring * .62, seen);
  }
  gl_FragColor = vec4(pow(c, vec3(.9)), 1.);
}`;

/** At most so often a second: it turns slowly. */
const APART = 1000 / 22;
/** Slower than this, in ms, and it stands still: the table comes first. */
const TOO_SLOW = 24;
/** The first pictures also set everything up, so these are the ones that count. */
const TRIALS = [3, 6] as const;
/** Where the planet looks its best at the start, in seconds. */
const START = 40;

function build(gl: WebGLRenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind);
    if (shader === null) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

export interface Sky {
  resize(pixels: number): void;
  end(): void;
}

/**
 * Draws it in `frame`, `pixels` wide, and lets it turn unless `calm`. Without
 * WebGL there is only what the frame has behind it.
 */
export function runSky(frame: HTMLElement, pixels: number, calm: boolean): Sky {
  const canvas = document.createElement('canvas');
  canvas.width = pixels;
  canvas.height = pixels;
  frame.append(canvas);
  const gl = canvas.getContext('webgl', {
    antialias: false,
    preserveDrawingBuffer: true,
  });
  let program: WebGLProgram | null = null;
  let next = 0;
  let last = -Infinity;
  let drawn = 0;
  let slow = 0;
  const pixel = new Uint8Array(4);

  const measure = () => {
    if (gl === null || program === null) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(program, 'size'), canvas.width, canvas.height);
  };
  const draw = (now: number) => {
    if (gl === null || program === null) return;
    gl.uniform1f(gl.getUniformLocation(program, 'time'), now / 1000 + START);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawn += 1;
    if (drawn < TRIALS[0] || drawn > TRIALS[1]) return;
    // Reading a pixel back waits until the picture is really there.
    const from = performance.now();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (performance.now() - from > TOO_SLOW) slow += 1;
  };
  const turn = (now: number) => {
    if (now - last >= APART) {
      last = now;
      draw(now);
    }
    if (slow < 2) next = requestAnimationFrame(turn);
  };
  const start = () => {
    if (gl === null) return;
    program = build(gl);
    if (program === null) return;
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's, not React's
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    // One triangle that covers everything.
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    measure();
    if (calm) draw(0);
    else next = requestAnimationFrame(turn);
  };
  // A phone may take it away from a page that was in the background.
  const lost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(next);
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', start);
  start();

  return {
    resize(size) {
      if (size === canvas.width) return;
      canvas.width = size;
      canvas.height = size;
      measure();
      draw(calm ? 0 : performance.now());
    },
    end() {
      cancelAnimationFrame(next);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', start);
      canvas.remove();
      // A page has only so many of these, and would keep it for a long time.
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
