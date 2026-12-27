import { afterEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';

import { Rules } from './Rules';

afterEach(async () => {
  cleanup();
  await page.viewport(414, 896);
});

it('say what everything costs, and fit the narrowest phone', async () => {
  await page.viewport(320, 640);
  const screen = await render(
    <div style={{ width: 280 }}>
      <Rules />
    </div>,
  );
  await document.fonts.ready;
  for (const cost of [
    '1 bloomwood and 1 amber',
    '1 bloomwood and 1 silk',
    '1 bloomwood, 1 amber, 1 silk and 1 sunseed',
    '2 sunseed and 3 skyglass',
    '1 silk, 1 sunseed and 1 skyglass',
  ])
    await expect.element(screen.getByText(cost, { exact: true })).toBeVisible();
  expect(screen.container.firstElementChild?.scrollWidth).toBeLessThanOrEqual(280);
});
