import { expect, it } from 'vitest';

import { runSky } from './sky';

it('takes the planet away with everything it used', ({ skip }) => {
  const frame = document.createElement('div');
  const end = runSky(frame, 32, true);
  const canvas = frame.querySelector('canvas');
  const gl = canvas?.getContext('webgl');
  if (gl == null) return skip('this browser has no WebGL here');
  expect(gl.isContextLost()).toBe(false);
  end();
  expect(frame.children).toHaveLength(0);
  expect(gl.isContextLost()).toBe(true);
});

it('can be drawn again and again', () => {
  const frame = document.createElement('div');
  for (let i = 0; i < 20; i++) runSky(frame, 8, true)();
  const end = runSky(frame, 8, true);
  expect(frame.querySelectorAll('canvas')).toHaveLength(1);
  end();
});
