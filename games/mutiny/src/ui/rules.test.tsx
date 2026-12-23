import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';

import { Rules } from './Rules';

afterEach(async () => {
  cleanup();
  await page.viewport(414, 896);
});

const TWO = { name: 'With two players' };

describe('the rules', () => {
  it('only tell two players what is different for them', async () => {
    const two = await render(<Rules players={2} options={{}} />);
    await expect.element(two.getByRole('heading', TWO)).toBeVisible();
    expect(two.getByText(/^Each of you chooses/).elements()).toEqual([]);
    await two.rerender(<Rules players={2} options={{ pick: true }} />);
    await expect.element(two.getByText(/^Each of you chooses/)).toBeVisible();
    await two.rerender(<Rules players={3} options={{ pick: true }} />);
    expect(two.getByRole('heading', TWO).elements()).toEqual([]);
  });

  it('fit the narrowest phone', async () => {
    await page.viewport(320, 640);
    const screen = await render(
      <div style={{ width: 280 }}>
        <Rules players={2} options={{ pick: true }} />
      </div>,
    );
    await document.fonts.ready;
    expect(screen.container.firstElementChild?.scrollWidth).toBeLessThanOrEqual(280);
  });
});
