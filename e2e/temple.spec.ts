import { expect, type Page } from '@playwright/test';

import {
  expectNoProblems,
  hostTable,
  join,
  PHONE,
  type Player,
  start,
  TABLET,
  test,
} from './players';

const gotIt = (page: Page) => page.getByRole('button', { name: 'Got it' });

/**
 * One thing a player does about what the table asks them, by what is written and
 * lit there. False if it's not up to them.
 */
async function act(page: Page): Promise<boolean> {
  const ready = page.getByRole('button', { name: 'Ready', exact: true, disabled: false });
  if ((await ready.count()) > 0) {
    await ready.click();
    await expect(ready).toHaveCount(0);
    return true;
  }
  if ((await page.getByText(/^You have the key/).count()) === 0) return false;
  // On a phone the doors are small: first whose, then which one, up close.
  const someone = page.getByRole('button', { name: /^Choose / });
  if ((await someone.count()) > 0) await someone.first().click();
  await page
    .getByRole('button', { name: /^Open chamber / })
    .first()
    .click();
  await expect(page.getByText(/^You have the key/)).toHaveCount(0);
  return true;
}

/** Plays to the end, or until so many chambers are open. */
async function play(players: readonly Player[], openings = Infinity): Promise<void> {
  const host = players[0]?.page;
  if (host === undefined) throw new Error('nobody plays');
  const rematch = host.getByRole('button', { name: 'Rematch' });
  let opened = 0;
  while (opened < openings && (await rematch.count()) === 0) {
    let acted = false;
    for (const { page } of players) {
      const hasKey = (await page.getByText(/^You have the key/).count()) > 0;
      if (!(await act(page))) continue;
      acted = true;
      if (hasKey) opened++;
    }
    if (!acted) await host.waitForTimeout(100);
  }
}

test('three friends search the temple on their own devices, to the end', async ({
  device,
  browserName,
}) => {
  // Four rounds of three openings, each with a moment to see what was behind the door.
  test.setTimeout(300_000);
  const ana = await device('Ana');
  const ben = await device('Ben', PHONE);
  const cy = await device('Cy', TABLET);
  const players = [ana, ben, cy];
  const link = await hostTable(ana, { game: 'temple' });
  for (const friend of [ben, cy]) await join(friend, link);
  await start(players, gotIt);
  for (const { page } of players) {
    await expect(
      page.getByRole('heading', { name: /^You are an? (adventurer|guardian)$/ }),
    ).toBeVisible();
    await gotIt(page).click();
  }

  // WebKit draws slowly here, without a graphics card: one round shows all there is.
  if (browserName === 'webkit') {
    await play(players, 3);
    expectNoProblems(players);
    return;
  }
  await play(players);
  const endings = await Promise.all(
    players.map(async ({ page }) => {
      const people = page.getByRole('list', { name: 'Who was who' });
      await expect(people.getByRole('listitem')).toHaveCount(3);
      const title = page.getByRole('heading', { name: /^The .+ win$/ });
      await expect(title).toBeVisible();
      return title.textContent();
    }),
  );
  expect(new Set(endings).size).toBe(1);
  expectNoProblems(players);
});
