import {
  type BrowserContext,
  type BrowserContextOptions,
  test as base,
  expect,
  type Locator,
  type Page,
} from '@playwright/test';

/** Someone at the table, on a device of their own. */
export interface Player {
  name: string;
  page: Page;
  /** What went wrong on their page: errors, and anything the browser refused to run. */
  problems: string[];
}

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
export const TABLET = { viewport: { width: 1180, height: 820 }, hasTouch: true };

/** What browsers say that is no problem of the app's. */
const NOTICES = [
  // Chrome on plain http, as in these tests: the header works over https.
  /Cross-Origin-Opener-Policy header has been ignored/,
  // WebKit doesn't know the keyboard setting that Chrome uses.
  /interactive-widget/,
];

type NewDevice = (name: string, options?: BrowserContextOptions) => Promise<Player>;

/**
 * The tests, with `device`: a new device with nothing stored, as a friend
 * opening the link for the first time. Each is closed when the test ends.
 */
export const test = base.extend<{ device: NewDevice }>({
  device: async ({ browser, browserName }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (name, options = {}) => {
      const context = await browser.newContext(options);
      contexts.push(context);
      // Playwright's WebKit for Windows crashes as one screen fades to the next, which
      // neither its Linux build nor Safari does. There, screens just swap.
      if (browserName === 'webkit' && process.platform === 'win32') {
        await context.addInitScript(() => {
          Object.defineProperty(document, 'startViewTransition', { value: undefined });
        });
      }
      const page = await context.newPage();
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('crash', () => problems.push('the page crashed'));
      page.on('console', (message) => {
        const text = message.text();
        if (message.type() === 'error' && !NOTICES.some((n) => n.test(text))) {
          problems.push(text);
        }
      });
      return { name, page, problems };
    });
    for (const context of contexts) await context.close();
  },
});

/** Nothing went wrong on anyone's page. */
export function expectNoProblems(players: readonly Player[]): void {
  expect(players.flatMap((p) => p.problems.map((text) => `${p.name}: ${text}`))).toEqual(
    [],
  );
}

/** Opens a table, for the sandbox unless told otherwise, and returns its link. */
export async function hostTable(
  host: Player,
  {
    game = 'sandbox',
    password,
    rounds,
    switches = [],
    choices = {},
    picks = [],
  }: {
    game?: string;
    password?: string;
    rounds?: string;
    switches?: readonly string[];
    /** What to choose for settings with more than two ways, by their label. */
    choices?: Readonly<Record<string, string>>;
    /** What to pick where every way is shown, once the switches are on. */
    picks?: readonly string[];
  } = {},
): Promise<string> {
  const { page } = host;
  await page.goto(`/new/${game}`);
  await page.getByRole('textbox', { name: 'Your name' }).fill(host.name);
  if (rounds !== undefined) {
    await page.getByRole('combobox', { name: 'Rounds' }).selectOption(rounds);
  }
  if (password !== undefined) {
    await page.getByRole('textbox', { name: 'Table password (optional)' }).fill(password);
  }
  for (const [name, label] of Object.entries(choices)) {
    await page.getByRole('combobox', { name }).selectOption(label);
  }
  for (const name of switches) await page.getByRole('switch', { name }).check();
  for (const name of picks) await page.getByRole('radio', { name }).check();
  await page.getByRole('button', { name: 'Create table' }).click();
  await expect(page.getByRole('list', { name: 'Players' })).toBeVisible();
  return page.url();
}

/** Opens the link and sits down, in the lobby or between games. */
export async function join(
  player: Player,
  link: string,
  { password }: { password?: string } = {},
): Promise<void> {
  const { page } = player;
  await page.goto(link);
  await page.getByRole('textbox', { name: 'Your name' }).fill(player.name);
  if (password !== undefined) {
    await page.getByRole('textbox', { name: 'Table password' }).fill(password);
  }
  await page.getByRole('button', { name: 'Join' }).click();
  // The lobby, or between games the last result.
  await expect(page.getByRole('list', { name: /^(Players|Seats)$/ })).toBeVisible();
}

/** Everyone says they're ready, and the host starts. `dealt` is what the game begins with. */
export async function start(
  players: readonly Player[],
  dealt: (page: Page) => Locator = hand,
): Promise<void> {
  for (const { page } of players)
    await page.getByRole('button', { name: 'I’m ready' }).click();
  await players[0]?.page.getByRole('button', { name: 'Start' }).click();
  // The first picture of a table can take a while where several share one machine.
  for (const { page } of players)
    await expect(dealt(page)).toBeVisible({ timeout: 60_000 });
}

export const hand = (page: Page) => page.getByRole('group', { name: 'Your hand' });

/** One move by whoever's turn it is: their first card, or a pass. False when nobody could move. */
export async function move(players: readonly Player[]): Promise<boolean> {
  for (const { page } of players) {
    const pass = page.getByRole('button', { name: 'Pass', exact: true });
    if ((await pass.count()) === 0 || !(await pass.isEnabled())) continue;
    const card = hand(page).getByRole('button').first();
    if ((await card.count()) > 0 && (await card.isEnabled())) {
      // The first press picks the card up, the second plays it.
      await card.click();
      await card.click();
    } else {
      await pass.click();
    }
    await expect(pass).toBeDisabled();
    return true;
  }
  return false;
}

/** Plays until the host is offered a rematch. */
export async function playToTheEnd(players: readonly Player[]): Promise<void> {
  const host = players[0]?.page;
  if (host === undefined) throw new Error('nobody plays');
  const rematch = host.getByRole('button', { name: 'Rematch' });
  for (let moves = 0; (await rematch.count()) === 0; moves++) {
    if (moves > 400) throw new Error('the game did not end');
    if (!(await move(players))) await host.waitForTimeout(100);
  }
}
