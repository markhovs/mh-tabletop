/** Clouds and haze before whatever is far away: things sink into them instead of standing on top. */
import type { Color, IUniform, MeshStandardMaterial, Texture, Vector2 } from 'three';

export interface Veil {
  /** The clouds as they were just drawn; their alpha is how far away they are. */
  uC: IUniform<Texture | null>;
  /** How many pixels the picture has. */
  uScr: IUniform<Vector2>;
  uHaze: IUniform<Color>;
}

export const VEILED = 'uniform sampler2D uC; uniform vec2 uScr; uniform vec3 uHaze;\n';

/** Hides the colour behind the clouds; `distance` is GLSL for how far away it is. */
export const veil = (distance: string) => /* glsl */ `
{
  vec4 cloud = texture2D(uC, gl_FragCoord.xy / uScr);
  float away = ${distance};
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, smoothstep(17., 92., away) * .8);
  // Where the depth is at its end there is no cloud.
  float before = smoothstep(-.8, 2.6, away - cloud.a) * (1. - smoothstep(55., 59.5, cloud.a));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, cloud.rgb, before * .97);
}`;

/** The same material, seen through the clouds. */
export function veiled(
  material: MeshStandardMaterial,
  uniforms: Veil,
): MeshStandardMaterial {
  const far = material.clone();
  const key = material.customProgramCacheKey();
  far.fog = false;
  far.onBeforeCompile = (shader, renderer) => {
    material.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader =
      VEILED +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        veil('length(vViewPosition)'),
      );
  };
  far.customProgramCacheKey = () => `${key} veiled`;
  return far;
}
