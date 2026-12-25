import { expect, type Page } from '@playwright/test';

import {
  expectNoProblems,
  hostTable,
  join,
  PHONE,
  type Player,
  start,
  test,
} from './players';

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string', disabled: false });
const places = (page: Page) =>
  page.getByRole('group', { name: 'Places to choose from' }).getByRole('button');

/** One thing a player does about what the table asks them. What it was, if anything. */
async function act(page: Page): Promise<string | null> {
  if ((await places(page).count()) > 0) {
    // The keys do what a tap on the island does.
    await places(page).first().press('Enter');
    const go = button(page, /^(Place|Build|Send)$/);
    await go.click();
    await expect(go).toHaveCount(0);
    return 'place';
  }
  const give = button(page, /^Give back 1 /);
  if ((await give.count()) > 0) {
    while ((await give.count()) > 0) await give.first().click();
    await button(page, 'Give back').click();
    return 'give';
  }
  const from = page
    .getByRole('group', { name: 'What you can build' })
    .getByRole('button', { name: /, \d+ goods?$/, disabled: false });
  for (const [what, answer] of [
    ['begin', button(page, 'Begin here')],
    ['roll', button(page, 'Roll')],
    ['steal', from],
    ['end', button(page, 'End turn')],
  ] as const) {
    if ((await answer.count()) === 0) continue;
    await answer.first().click();
    await expect(answer).toHaveCount(0);
    return what;
  }
  return null;
}

/** Plays until so many turns have ended. */
async function play(players: readonly Player[], turns: number): Promise<void> {
  let ended = 0;
  let moved = Date.now();
  while (ended < turns) {
    if (Date.now() - moved > 60_000) throw new Error('nobody can do anything');
    for (const { page } of players) {
      const done = await act(page);
      if (done !== null) moved = Date.now();
      if (done === 'end') ended++;
    }
    await players[0]?.page.waitForTimeout(100);
  }
}

test('three friends settle on the island and take their turns', async ({
  device,
  browserName,
}) => {
  test.setTimeout(300_000);
  // The island is drawn without a graphics card here, so on small screens.
  const ana = await device('Ana', { viewport: { width: 900, height: 640 } });
  const ben = await device('Ben', PHONE);
  const cy = await device('Cy', PHONE);
  const players = [ana, ben, cy];
  // WebKit is slower still: there the first cottages are in place, and one turn shows how it plays.
  const slow = browserName === 'webkit';
  const link = await hostTable(ana, {
    game: 'skyfolk',
    choices: slow ? { Island: 'First flight' } : {},
  });
  for (const friend of [ben, cy]) await join(friend, link);
  await start(players, (page) => page.getByRole('group', { name: 'Your goods' }));

  // Whoever's turn it is, a flare is seen by everyone whose island is there.
  const gardens = (page: Page) =>
    page.getByRole('group', { name: 'Send a flare' }).getByRole('button');
  // Without a graphics card, it takes its time to rise.
  for (const { page } of players)
    await expect(gardens(page)).toHaveCount(19, { timeout: 60_000 });
  await expect(async () => {
    const seen = [ana, ben, cy].map(({ page }) =>
      page
        .getByText(new RegExp(`^${page === ben.page ? 'You send' : 'Ben sends'} a flare`))
        .waitFor({ state: 'attached', timeout: 8_000 }),
    );
    await Promise.all([gardens(ben.page).nth(4).press('Enter'), ...seen]);
  }).toPass({ timeout: 60_000 });

  await play(players, slow ? 1 : 3);
  for (const { page } of players) {
    // Everyone placed two cottages, and sees the same of the others.
    await expect(button(page, /^(Ana|Ben|Cy|You): 2 points/)).toHaveCount(3);
  }
  expectNoProblems(players);
});
