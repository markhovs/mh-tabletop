import { errors, expect, type Page } from '@playwright/test';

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

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string', disabled: false });

/** What a player may be asked, and what these ones answer, the first that is there. */
const ANSWERS = [
  /^Airlock/,
  /^Sabotage/,
  /^Tax/,
  /^Choose /,
  'Let it pass',
  'Allow it',
  'Show it',
  'It was a bluff',
] as const;

/** A press that takes longer has something in its way, or the clock was quicker. */
const PATIENCE = { timeout: 5_000 };

/** One thing a player does about what the table asks them. False if it asks nothing. */
async function act(page: Page): Promise<boolean> {
  const crew = page.getByRole('group', { name: 'Your crew' }).getByRole('button');
  for (const answer of [...ANSWERS.map((name) => button(page, name)), crew]) {
    if ((await answer.count()) === 0) continue;
    const asked = await page.getByRole('heading', { level: 2 }).allTextContents();
    await answer.first().click(PATIENCE);
    // The same may be asked again later, but never at once.
    await expect
      .poll(async () => {
        const now = await page.getByRole('heading', { level: 2 }).allTextContents();
        return now.join() !== asked.join() || (await answer.count()) === 0;
      })
      .toBe(true);
    return true;
  }
  return false;
}

/** Plays to the end, or until so many answers were given. */
async function play(players: readonly Player[], most = Infinity): Promise<void> {
  const host = players[0]?.page;
  if (host === undefined) throw new Error('nobody plays');
  const rematch = host.getByRole('button', { name: 'Rematch' });
  let given = 0;
  let missed = 0;
  let moved = Date.now();
  while (given < most && (await rematch.count()) === 0) {
    if (Date.now() - moved > 60_000) throw new Error('nobody can answer');
    for (const { name, page } of players) {
      try {
        if (!(await act(page))) continue;
        given++;
        missed = 0;
        moved = Date.now();
      } catch (error) {
        // Now and then is bad luck. Again and again, something is in the way.
        if (!(error instanceof errors.TimeoutError) || ++missed > 5)
          throw new Error(`${name} could not answer`, { cause: error });
      }
    }
    await host.waitForTimeout(100);
  }
}

test('three friends fight for the bridge on their own devices, to the end', async ({
  device,
  browserName,
}) => {
  test.setTimeout(300_000);
  const ana = await device('Ana');
  const ben = await device('Ben', PHONE);
  const cy = await device('Cy', TABLET);
  const players = [ana, ben, cy];
  const link = await hostTable(ana, { game: 'mutiny' });
  for (const friend of [ben, cy]) await join(friend, link);
  await start(players, (page) => page.getByRole('group', { name: 'Your crew' }));

  // The slip is there for whoever wants to read it.
  await button(ben.page, 'Actions').click();
  await expect(ben.page.getByRole('table', { name: 'Always available' })).toBeVisible();
  await button(ben.page, 'Actions').click();

  // WebKit draws slowly here, without a graphics card: a few turns show how it plays.
  if (browserName === 'webkit') {
    await play(players, 8);
    expectNoProblems(players);
    return;
  }
  await play(players);
  const endings = await Promise.all(
    players.map(async ({ page }) => {
      const title = page.getByRole('heading', { name: /bridge/ });
      await expect(title).toBeVisible();
      return title.textContent();
    }),
  );
  expect(endings.filter((title) => title === 'The bridge is yours')).toHaveLength(1);
  expect(new Set(endings).size).toBe(2);
  expectNoProblems(players);
});
