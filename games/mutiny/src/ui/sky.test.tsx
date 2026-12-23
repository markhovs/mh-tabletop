import { expect, it } from 'vitest';

import { runSky } from './sky';

it('takes the planet away with everything it used', ({ skip }) => {
  const frame = document.createElement('div');
  const sky = runSky(frame, 32, true);
  const canvas = frame.querySelector('canvas');
  const gl = canvas?.getContext('webgl');
  if (gl == null) return skip('this browser has no WebGL here');
  expect(gl.isContextLost()).toBe(false);
  sky.end();
  expect(frame.children).toHaveLength(0);
  expect(gl.isContextLost()).toBe(true);
});

it('keeps what it has when the window changes size', () => {
  const frame = document.createElement('div');
  const sky = runSky(frame, 32, true);
  const canvas = frame.querySelector('canvas');
  sky.resize(48);
  expect(frame.querySelector('canvas')).toBe(canvas);
  expect([canvas?.width, canvas?.height]).toEqual([48, 48]);
  sky.end();
});
