import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

import { clashes, renderTable, settled } from '../test/crowd';
import { SCREENS as COMMON, outside } from '../test/shootout-room';
import {
  ANA,
  act,
  BEN,
  begin,
  CLEO,
  entry,
  type State,
  seenBy,
} from '../test/skyfolk-room';

vi.mock(
  '../../../../games/skyfolk/src/ui/world/world',
  () => import('../test/still-island'),
);

afterEach(() => page.viewport(414, 896));

const SCREENS = [...COMMON, [320, 568], [667, 375], [568, 320]] as const;

const NOBODYS = { [ANA]: [], [BEN]: [], [CLEO]: [] };
/** The hardest there is to fit: many goods, and cards of every kind. */
const rich = (given: Partial<State> = {}): State =>
  begin(4, {
    route: BEN,
    circle: ANA,
    ...given,
    hands: { [ANA]: [12, 12, 12, 12, 12], [BEN]: [3, 0, 0, 0, 0] },
    cards: {
      ...NOBODYS,
      [ANA]: (
        ['stormcaller', 'builders', 'windfall', 'gathering', 'moon-gate'] as const
      ).map((kind) => ({ kind, turn: 1 })),
    },
  });
const MOMENTS: Readonly<Record<string, () => State>> = {
  'your turn': rich,
  'the dice to roll': () => rich({ step: { kind: 'roll' }, rolled: false }),
  'the dice for the first turn': () =>
    rich({
      step: {
        kind: 'first',
        round: 0,
        among: [ANA, BEN, CLEO],
        thrown: { [BEN]: [6, 5] },
      },
      turns: 0,
    }),
  'the first cottage': () => rich({ step: { kind: 'cottage', placed: 0 }, turns: 0 }),
  'goods to give back': () => rich({ step: { kind: 'discard', owes: { [ANA]: 30 } } }),
  'someone to take from': () =>
    rich({ step: { kind: 'steal', from: [BEN, CLEO, 'seat_dev'] } }),
};
const boxes = (what: string) =>
  [...document.querySelectorAll(what)].map((el, i): [string, DOMRect] => [
    `${el.getAttribute('data-place') ?? el.getAttribute('aria-label') ?? el.textContent} ${i}`,
    el.getBoundingClientRect(),
  ]);

describe.each(SCREENS)('a table at %i×%i', (width, height) => {
  it.each(Object.entries(MOMENTS))('has room for %s', async (_, make) => {
    await page.viewport(width, height);
    const { screen } = await renderTable(entry, seenBy(make()));
    await expect.element(screen.getByRole('group', { name: 'Your goods' })).toBeVisible();
    await document.fonts.ready;
    await settled();
    const banners = boxes('[data-place="banner"]');
    expect(banners).toHaveLength(4);
    const goods = boxes('[aria-label="Your goods"] > *');
    const back = boxes('[aria-label="Your goods"] > button');
    const things = [
      ...back,
      ...boxes('[data-place="say"]').filter(([, { width: w }]) => w > 40),
      // While goods go back on a small screen, nothing can be built.
      ...boxes('[aria-label="What you can build"] > *').filter(
        ([, box]) => box.width > 0,
      ),
      ...boxes('[data-table] [class*="buttons"] button'),
      ...boxes('[data-place="tray"] [class*="buttons"] button'),
      ...banners,
      ...boxes('button[aria-label^="Chat"], button[aria-label^="Log"]'),
      ...boxes('[data-table] button[aria-label="Look from above"]'),
    ];
    if (back.length === 0) things.push(...goods);
    expect(clashes(things)).toEqual([]);
    expect(outside(things, width, height)).toEqual([]);
    // What a finger must hit.
    for (const [name, box] of things.filter(
      (thing) =>
        !thing[0].startsWith('say') && (back.length > 0 || !goods.includes(thing)),
    ))
      expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(40);
  });

  it.each([
    ['a trade', ANA, 'Trade'],
    ['your cards', ANA, 'Cards: 5'],
    ['an idea for a trade', BEN, 'Offer a trade'],
  ])('shows %s, and all of it can be reached', async (_, you, name) => {
    await page.viewport(width, height);
    const { screen } = await renderTable(entry, seenBy(rich(), you));
    await screen.getByRole('button', { name, exact: true }).click();
    await settled();
    const [panel] = boxes('[data-place="panel"]');
    if (panel === undefined) throw new Error('the panel is there');
    expect(outside([panel], width, height)).toEqual([]);
    // Cards lie side by side, and are pushed along where there are too many.
    const rows = [...document.querySelectorAll('[class*="fan"]')];
    for (const row of rows) expect(getComputedStyle(row).overflowX).toBe('auto');
    for (const [label, box] of boxes(
      '[data-place="panel"] > :not([class*="fan"]) button',
    )) {
      expect(box.left, label).toBeGreaterThanOrEqual(panel[1].left - 1);
      expect(box.right, label).toBeLessThanOrEqual(panel[1].right + 1);
    }
  });

  it('shows what each thing costs, large and apart', async () => {
    await page.viewport(width, height);
    await renderTable(entry, seenBy(rich()));
    await expect.poll(() => boxes('[data-place="price"]').length).toBe(4);
    await settled();
    const prices = boxes('[data-place="price"]');
    expect(clashes(prices)).toEqual([]);
    expect(outside(prices, width, height)).toEqual([]);
    const [thing] = boxes('[aria-label="What you can build"] > *');
    for (const [name, box] of boxes('[data-place="price"] img'))
      expect(box.width, name).toBeGreaterThan((thing?.[1].width ?? 0) / 4);
  });

  it('shows an offer whole', async () => {
    await page.viewport(width, height);
    const start = act(rich(), ANA, { type: 'offer', trade: [2, -1, -1, -1, -1] });
    const { screen } = await renderTable(entry, seenBy(start, BEN));
    await expect.element(screen.getByRole('button', { name: 'Yes' })).toBeVisible();
    await settled();
    expect(outside(boxes('[data-place="panel"] button'), width, height)).toEqual([]);
  });
});
