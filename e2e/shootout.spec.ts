import { errors, expect, type Locator, type Page } from '@playwright/test';

import {
  expectNoProblems,
  hand,
  hostTable,
  join,
  PHONE,
  type Player,
  start,
  TABLET,
  test,
} from './players';

const HARM = /^(Shot|Gatling|Duel|Ambush),/;
/** Answers that bring the end nearer, as they stand on the sign. */
const GIVING_IN = /^(Take the hit|Go down|From the deck)$/;
/** The plainest answer to what an event asks. */
const TO_AN_EVENT = /^(Hearts|Stay)$/;
const CHOOSING = /^(Take it|Put it back|Keep it|This one|This card|Give it to .+)$/;
/** What a player is asked to choose a card for, as it stands on the sign. */
const CHOOSE_A_CARD =
  /^(Take a card|Put one back|Keep one|.*Pick one|Choose a card for|Choose the card)/;
const DISCARDING = /^Discard (it|them)$/;

/** The table may move on just before a press: then there is nothing left to wait for. */
const PATIENCE = { timeout: 2_000 };

/**
 * Where a card shows: those in a hand overlap, and are turned. `null` while it is on its way,
 * or past the edge of a full hand, which is then moved along for the next look.
 * Gives up like a press does, should the card be gone: options come after the argument.
 */
const visibleAt = (card: Locator) =>
  card.evaluate(
    (element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      for (let y = height / 2; y < height; y += 6) {
        for (let x = 4; x < width; x += 6) {
          // With a finger's room to the right of it.
          const shows = [0, 10].every((more) =>
            element.contains(document.elementFromPoint(left + x + more, top + y)),
          );
          if (shows) return { x: x + 5, y };
        }
      }
      const row = element.closest('.overflow-x-auto');
      if (row !== null) {
        const { left: from, width: room } = row.getBoundingClientRect();
        row.scrollLeft += left + width / 2 - (from + room / 2);
      }
      return null;
    },
    undefined,
    PATIENCE,
  );

/** Presses a card where it shows; if the hand moved meanwhile, looks again and presses where it is now. */
async function press(card: Locator): Promise<void> {
  for (let looks = 1; ; looks++) {
    let position = await visibleAt(card);
    for (let tries = 0; position === null && tries < 20; tries++) {
      await card.page().waitForTimeout(100);
      position = await visibleAt(card);
    }
    if (position === null) throw new Error('the card is out of sight');
    try {
      // Short at first, as the card may have moved on; then longer, for a slow browser.
      await card.click({ timeout: 700 * 2 ** (looks - 1), position });
      return;
    } catch (error) {
      if (!(error instanceof errors.TimeoutError)) throw error;
      // A slow browser can take the press and say so too late: another would undo it.
      if ((await card.getAttribute('aria-pressed', PATIENCE)) === 'true') return;
      if (looks === 3) throw error;
    }
  }
}

/**
 * One thing a player does about what the table asks them, the way a person
 * would: by what is lit, lifted and written there. False if it's not up to them.
 */
async function act(page: Page): Promise<boolean> {
  // Not one that was just pressed, and waits for the answer.
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, disabled: false });
  const giveIn = button(GIVING_IN);
  if ((await giveIn.count()) > 0) {
    await giveIn.click(PATIENCE);
    return true;
  }
  const plain = button(TO_AN_EVENT);
  if ((await plain.count()) > 0) {
    await plain.click(PATIENCE);
    return true;
  }
  if ((await page.getByRole('heading', { name: /^The gang wants/ }).count()) > 0) {
    await page
      .getByRole('region', { name: 'Cards to choose from' })
      .getByRole('button')
      .first()
      .click(PATIENCE);
    await button('Give it up').click(PATIENCE);
    return true;
  }
  // A press that came late can open the sheet about a player, over the hand.
  const close = page.getByRole('dialog').getByRole('button', { name: 'Close' });
  if ((await close.count()) > 0) await close.click(PATIENCE);
  const discarding = page.getByRole('button', { name: DISCARDING });
  if ((await discarding.count()) > 0) {
    // One card after another, until there are as many as there have to be. Only those
    // not chosen yet: after a miss, this starts again, and pressing a chosen one unchooses it.
    const cards = hand(page).getByRole('button', { disabled: false });
    while ((await button(DISCARDING).count()) === 0) {
      const next = await cards.evaluateAll((all) =>
        all.findIndex((card) => card.ariaPressed !== 'true'),
      );
      // Nothing left to choose: they were just discarded, and the sign is on its way out.
      if (next === -1) return false;
      await press(cards.nth(next));
      // A press beside a card that is still rising can miss: then this gives up like a press does.
      await cards.nth(next).and(page.locator('[aria-pressed="true"]')).waitFor(PATIENCE);
    }
    await button(DISCARDING).click(PATIENCE);
    return true;
  }
  if ((await page.getByText(/^Tap a lit player to read their ability/).count()) > 0) {
    // Whose ability it is comes up to read first.
    await button(/^Choose /)
      .first()
      .click(PATIENCE);
    await button('Borrow it').click(PATIENCE);
    return true;
  }
  const sign = page.getByText(CHOOSE_A_CARD);
  if ((await sign.count()) > 0) {
    const offered = page
      .getByRole('region', { name: 'Cards to choose from' })
      .getByRole('button');
    const open = (await offered.count()) > 0 ? offered : hand(page).getByRole('button');
    await press(open.first());
    await button(CHOOSING).click(PATIENCE);
    return true;
  }
  // A card that hits everyone has a button; the others need someone to aim at.
  const aim = button(/^(Play it|Choose .*)$/).first();
  // A card is up already, after a press that missed: on a phone its sign covers "End turn".
  const up = hand(page).locator('[aria-pressed="true"]');
  if ((await up.count()) > 0 && (await aim.count()) > 0) {
    await aim.click(PATIENCE);
    return true;
  }
  const end = button('End turn');
  if ((await end.count()) === 0) return false;
  const harm = hand(page)
    .getByRole('button', { name: HARM })
    .and(page.locator(':not([aria-disabled])'));
  if ((await harm.count()) === 0) {
    await end.click(PATIENCE);
    return true;
  }
  await press(harm.first());
  await aim.click(PATIENCE);
  return true;
}

/** Plays to the end, or only so many moves. */
async function play(players: readonly Player[], moves = Infinity): Promise<void> {
  const [host] = players;
  if (host === undefined) throw new Error('nobody plays');
  const rematch = host.page.getByRole('button', { name: 'Rematch' });
  let made = 0;
  let missed = 0;
  let moved = Date.now();
  while (made < moves && (await rematch.count()) === 0) {
    if (Date.now() - moved > 60_000) throw new Error('nobody can move');
    for (const { name, page } of players) {
      try {
        if (await act(page)) {
          made++;
          missed = 0;
          moved = Date.now();
          break;
        }
      } catch (error) {
        // Now and then is bad luck. Again and again, something is in the way.
        if (!(error instanceof errors.TimeoutError) || ++missed > 5) {
          throw new Error(`${name} could not make a move`, { cause: error });
        }
      }
    }
  }
}

test('four friends play a shootout on their own devices, to the end', async ({
  device,
  browserName,
}) => {
  const ana = await device('Ana');
  const ben = await device('Ben', PHONE);
  const cy = await device('Cy', TABLET);
  const dana = await device('Dana', {
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const players = [ana, ben, cy, dana];
  const link = await hostTable(ana, { game: 'shootout' });
  for (const friend of [ben, cy, dana]) await join(friend, link);
  await start(players);
  // The first picture of a table can take a while where several share one machine.
  for (const { name, page } of players) {
    const card = hand(page).getByRole('button').first();
    await expect
      .poll(() => visibleAt(card), { message: `${name} has cards`, timeout: 30_000 })
      .not.toBeNull();
  }

  // WebKit draws slowly here, without a graphics card: a whole game would take minutes,
  // and even a dozen moves on four devices at once come close to the usual limit.
  if (browserName === 'webkit') {
    test.setTimeout(300_000);
    await play(players, 12);
    expectNoProblems(players);
    return;
  }
  await play(players);
  const endings = await Promise.all(
    players.map(async ({ page }) => {
      const title = page.getByRole('heading', { name: / wins?$/ });
      await expect(title).toBeVisible();
      await expect(
        page.getByRole('list', { name: 'Who was who' }).getByRole('listitem'),
      ).toHaveCount(4);
      return title.textContent();
    }),
  );
  expect(new Set(endings).size).toBe(1);
  expectNoProblems(players);
});

/** Settings of the game that more games are played with, to the end. */
const TABLES = [
  ['a Cowtown shootout', { switches: ['Cowtown'] }],
  ['a shootout with events', { switches: ['Cowtown'], choices: { Events: 'Town Talk' } }],
] as const;

for (const [what, settings] of TABLES) {
  test(`three friends play ${what}, to the end`, async ({ device, browserName }) => {
    const ana = await device('Ana');
    const ben = await device('Ben', PHONE);
    const cy = await device('Cy', TABLET);
    const players = [ana, ben, cy];
    const link = await hostTable(ana, { game: 'shootout', ...settings });
    for (const friend of [ben, cy]) await join(friend, link);
    await start(players);
    for (const { name, page } of players) {
      const card = hand(page).getByRole('button').first();
      await expect
        .poll(() => visibleAt(card), { message: `${name} has cards`, timeout: 30_000 })
        .not.toBeNull();
    }
    if ('choices' in settings) {
      await expect(ana.page.getByRole('button', { name: /^Next round: / })).toBeVisible();
    }
    if (browserName === 'webkit') {
      test.setTimeout(300_000);
      await play(players, 12);
      expectNoProblems(players);
      return;
    }
    await play(players);
    const endings = await Promise.all(
      players.map(async ({ page }) => {
        const title = page.getByRole('heading', { name: / wins?$/ });
        await expect(title).toBeVisible();
        await expect(
          page.getByRole('list', { name: 'Who was who' }).getByRole('listitem'),
        ).toHaveCount(3);
        return title.textContent();
      }),
    );
    expect(new Set(endings).size).toBe(1);
    expectNoProblems(players);
  });
}
