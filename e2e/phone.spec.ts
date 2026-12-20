import { expect } from '@playwright/test';

import { hand, hostTable, join, PHONE, start, test } from './players';

/** A mid-range phone on a busy mobile network: four times slower than this machine. */
async function slowPhone(page: import('@playwright/test').Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 100,
    downloadThroughput: (9_000_000 / 8) * 0.9,
    uploadThroughput: (3_000_000 / 8) * 0.9,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}

/** The longest any tap or key took from the press to the next drawn frame, in ms. */
const slowestResponse = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done) => {
        let slowest = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries())
            slowest = Math.max(slowest, entry.duration);
        }).observe({
          type: 'event',
          buffered: true,
          durationThreshold: 16,
        } as PerformanceObserverInit);
        setTimeout(() => done(slowest), 500);
      }),
  );

/**
 * The numbers are for reading; the test fails only where Google's Core Web
 * Vitals call an experience poor: over 4 s to show the page, over 500 ms to
 * answer a tap. Measured on a fast desktop, December 2026: 1.5 s to use the
 * home page, 1.3 s from invite to lobby, 40 ms for the slowest tap.
 */
const POOR = { showMs: 4_000, tapMs: 500 };

test('on a mid-range phone, pages are quick to use and taps quick to answer', async ({
  device,
}) => {
  const ana = await device('Ana', PHONE);
  await slowPhone(ana.page);
  const started = Date.now();
  await ana.page.goto('/');
  await expect(ana.page.getByRole('link', { name: /Shootout/ })).toBeVisible();
  const home = Date.now() - started;

  const ben = await device('Ben', PHONE);
  const link = await hostTable(ben);
  const opened = Date.now();
  await join(ana, link);
  const invite = Date.now() - opened;

  await start([ben, ana]);
  // Ben goes first, then Ana plays a card: pick it up, put it down.
  await ben.page.getByRole('button', { name: 'Pass', exact: true }).click();
  const card = hand(ana.page).getByRole('button').first();
  await card.click();
  await card.click();
  await expect(
    ana.page.getByRole('button', { name: 'Pass', exact: true }),
  ).toBeDisabled();
  await ana.page.getByRole('button', { name: /^Chat/ }).click();
  await ana.page.getByRole('button', { name: 'Close' }).click();
  const tap = await slowestResponse(ana.page);

  console.log(
    `phone: home ${home} ms, invite to lobby ${invite} ms, slowest tap ${tap} ms`,
  );
  expect(home).toBeLessThanOrEqual(POOR.showMs);
  expect(invite).toBeLessThanOrEqual(POOR.showMs);
  expect(tap).toBeLessThanOrEqual(POOR.tapMs);
});
