import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';

import { setups } from '../content/setup';
import { Rules } from './Rules';

afterEach(cleanup);

describe('the rules', () => {
  it.each(Object.keys(setups).map(Number))('point out a game for %i', async (players) => {
    const screen = await render(<Rules players={players} options={{}} />);
    const here = [...screen.container.querySelectorAll('tr[aria-current="true"]')];
    const { adventurers, guardians, gold, fire, empty } = setups[players] ?? {};
    expect(
      here.map((row) => [...row.children].map((cell) => Number(cell.textContent))),
    ).toEqual([[players, adventurers, guardians, gold, fire, empty]]);
  });

  it('point out nothing at a table that is too small to play', async () => {
    const screen = await render(<Rules players={1} options={{}} />);
    expect(screen.container.querySelector('[aria-current]')).toBeNull();
  });

  it('fit the narrowest phone', async () => {
    await page.viewport(320, 640);
    const screen = await render(
      <div style={{ width: 280 }}>
        <Rules players={10} options={{}} />
      </div>,
    );
    const sheet = screen.container.firstElementChild;
    expect(sheet?.scrollWidth).toBeLessThanOrEqual(280);
  });
});
