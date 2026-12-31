import { errors, expect as expectSoon, type Page } from '@playwright/test';

import {
  expectNoProblems,
  hostTable,
  join,
  PHONE,
  type Player,
  start,
  test,
} from './players';

/** Without a graphics card, a page may stand still for 20 seconds as the island is drawn. */
const expect = expectSoon.configure({ timeout: 45_000 });

/** After so long, whatever was there to press is gone, and one looks again. */
const AGAIN = { timeout: 30_000 };

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string', disabled: false });
const places = (page: Page) =>
  page.getByRole('group', { name: 'Places to choose from' }).getByRole('button');

/** One thing a player does about what the table asks them. What it was, if anything. */
async function act(page: Page): Promise<string | null> {
  if ((await places(page).count()) > 0) {
    // The keys do what a tap on the island does.
    const go = button(page, /^(Place|Build|Send|Fly there)$/);
    try {
      await places(page).first().press('Enter', AGAIN);
      await go.click(AGAIN);
    } catch (error) {
      if (!(error instanceof errors.TimeoutError)) throw error;
      // The place belonged to the question before, whose answer was still on its way.
      return null;
    }
    await expect(go).toHaveCount(0);
    return 'place';
  }
  const give = button(page, /^Give back 1 /);
  if ((await give.count()) > 0) {
    while ((await give.count()) > 0) await give.first().click();
    await button(page, 'Give back').click();
    return 'give';
  }
  const take = button(page, /^Take 1 /);
  if ((await take.count()) > 0) {
    while ((await take.count()) > 0) await take.first().click();
    await button(page, 'Take').click();
    return 'take';
  }
  const from = page
    .getByRole('group', { name: 'What you can build' })
    .getByRole('button', { name: /, \d+ goods?$/, disabled: false });
  for (const [what, answer] of [
    ['begin', button(page, 'Begin here')],
    ['roll', button(page, 'Roll')],
    // The storm, and then where to: the raider stays where it is.
    ['storm', button(page, 'The storm')],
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
    if (Date.now() - moved > 90_000) throw new Error('nobody can do anything');
    for (const { page } of players) {
      const done = await act(page);
      if (done !== null) moved = Date.now();
      // Whoever is next waits, so that this moment can be looked at.
      if (done === 'end' && ++ended === turns) return;
    }
    await players[0]?.page.waitForTimeout(100);
  }
}

test('three friends settle on the island and take their turns', async ({
  device,
  browserName,
}) => {
  test.setTimeout(420_000);
  // The island is drawn without a graphics card here, so on small screens.
  const ana = await device('Ana', { viewport: { width: 900, height: 640 } });
  const ben = await device('Ben', PHONE);
  const cy = await device('Cy', PHONE);
  const players = [ana, ben, cy];
  // WebKit is slower still: there the first cottages are in place, and one turn shows how it plays.
  const slow = browserName === 'webkit';
  const link = await hostTable(ana, {
    game: 'skyfolk',
    picks: slow ? ['First flight'] : [],
  });
  for (const friend of [ben, cy]) await join(friend, link);
  await start(players, (page) => page.getByRole('group', { name: 'Your goods' }));

  // Whoever's turn it is, a flare is seen by everyone whose island is there.
  const gardens = (page: Page) =>
    page.getByRole('group', { name: 'Send a flare' }).getByRole('button');
  // Without a graphics card, it takes its time to rise.
  for (const { page } of players)
    await expect(gardens(page)).toHaveCount(19, { timeout: 60_000 });
  // It only burns for a moment, and a slow page may not be asked in time: each notes it.
  for (const { page } of players)
    await page.evaluate(() => {
      const { body, documentElement } = document;
      new MutationObserver(() => {
        const told = /(Ben sends|You send) a flare/.exec(body.textContent)?.[0];
        if (told !== undefined) documentElement.dataset.flare = told;
      }).observe(body, { childList: true, subtree: true, characterData: true });
    });
  await expect(async () => {
    await gardens(ben.page).nth(4).press('Enter');
    for (const { page } of players)
      await expect(page.locator('html')).toHaveAttribute(
        'data-flare',
        page === ben.page ? 'You send a flare' : 'Ben sends a flare',
      );
  }).toPass({ timeout: 120_000 });

  await play(players, slow ? 1 : 3);
  for (const { page } of players) {
    // Everyone placed two cottages, and sees the same of the others.
    await expect(button(page, /^(Ana|Ben|Cy|You): 2 points/)).toHaveCount(3);
  }
  expectNoProblems(players);
});

test('five friends play on the large island, two in each turn', async ({
  device,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'five islands without a graphics card take it too long',
  );
  test.setTimeout(420_000);
  const players: Player[] = [];
  for (const name of ['Ana', 'Ben', 'Cy', 'Dee', 'Eli'])
    players.push(await device(name, PHONE));
  const [ana, ...friends] = players;
  if (ana === undefined) throw new Error('five players');
  const link = await hostTable(ana, {
    game: 'skyfolk',
    picks: ['First flight'],
  });
  for (const friend of friends) await join(friend, link);
  await start(players, (page) => page.getByRole('group', { name: 'Your goods' }));
  for (const { page } of players)
    await expect(
      page.getByRole('group', { name: 'Send a flare' }).getByRole('button'),
    ).toHaveCount(30, { timeout: 90_000 });

  // The first of a pair, and then the second, who has no dice.
  await play(players, 1);
  for (const { page } of players)
    await expect(page.getByRole('status').filter({ hasText: 'No dice' })).toBeVisible();
  await play(players, 1);
  for (const { page } of players) {
    await expect(page.getByText('next', { exact: true })).toBeVisible();
    await expect(button(page, /^(Ana|Ben|Cy|Dee|Eli|You): 2 points/)).toHaveCount(5);
  }
  expectNoProblems(players);
});

for (const [map, points] of [
  ['New shores', 2],
  ['The Kitemakers', 3],
  ['Raiders’ Roost', 3],
  ['Wonders of the Sky', 2],
] as const)
  test(`three friends begin on a map with more islands: ${map}`, async ({
    device,
    browserName,
  }) => {
    test.skip(
      browserName === 'webkit',
      'so many islands without a graphics card take it too long',
    );
    test.setTimeout(420_000);
    const ana = await device('Ana', PHONE);
    const friends = [await device('Ben', PHONE), await device('Cy', PHONE)];
    const players = [ana, ...friends];
    const link = await hostTable(ana, {
      game: 'skyfolk',
      switches: ['Skyfarers'],
      picks: [map],
    });
    for (const friend of friends) await join(friend, link);
    await start(players, (page) => page.getByRole('group', { name: 'Your goods' }));
    await play(players, 1);
    for (const { page } of players) {
      await expect(
        button(page, new RegExp(`^(Ana|Ben|Cy|You): ${points} points`)),
      ).toHaveCount(3);
      await expect(
        page.getByRole('group', { name: 'What you can build' }).getByText('Airship'),
      ).toBeVisible();
    }
    expectNoProblems(players);
  });
