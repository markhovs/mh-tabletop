import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';

import { clashes, renderTable, settled } from '../test/crowd';
import { SCREENS as COMMON, outside } from '../test/shootout-room';
import {
  ANA,
  act,
  atLostHome,
  BEN,
  begin,
  CLEO,
  DEV,
  entry,
  type State,
  seenBy,
  setSail,
} from '../test/skyfolk-room';

vi.mock(
  '../../../../games/skyfolk/src/ui/world/world',
  () => import('../test/still-island'),
);

afterEach(() => page.viewport(414, 896));

const SCREENS = [...COMMON, [320, 568], [667, 375], [568, 320]] as const;

/** The hardest there is to fit: many goods, and cards of every kind. */
const rich = (
  given: Partial<State> = {},
  players: 4 | 6 = 4,
  start: typeof begin = begin,
): State =>
  start(players, {
    route: BEN,
    circle: ANA,
    ...given,
    hands: {
      [ANA]: [12, 12, 12, 12, 12],
      [BEN]: [3, 0, 0, 0, 0],
      [CLEO]: [4, 4, 2, 1, 1],
    },
    cards: {
      [ANA]: (
        ['stormcaller', 'builders', 'windfall', 'gathering', 'moon-gate'] as const
      ).map((kind) => ({ kind, turn: 1 })),
      // The longest route, and two numbers of two digits.
      [BEN]: Array.from({ length: 12 }, () => ({ kind: 'builders', turn: 1 }) as const),
    },
  });
const onShores: typeof begin = (players, given) => setSail(players, 'shores', given);
const onLanterns: typeof begin = (players, given) => setSail(players, 'lanterns', given);
/** Two numbers of two digits, kites, and the storm circle, on one cloth. */
const onKites: typeof begin = (players, given) =>
  setSail(players, 'kites', {
    ...given,
    route: null,
    circle: BEN,
    kites: { ...given?.kites, [ANA]: 12, [BEN]: 11, [CLEO]: 0, [DEV]: 3 },
  });
const ROLL = { step: { kind: 'roll' }, rolled: false } as const;
const MOMENTS: Readonly<Record<string, () => State>> = {
  'your turn': rich,
  'the dice to roll': () => rich(ROLL),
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
  'someone to take from': () => rich({ step: { kind: 'steal', from: [BEN, CLEO, DEV] } }),
  'six players': () => rich({}, 6),
  'six, and the dice to roll': () => rich(ROLL, 6),
  'six, and the dice for the first turn': () =>
    rich(
      {
        step: { kind: 'first', round: 0, among: [ANA, CLEO], thrown: { [CLEO]: [6, 5] } },
        turns: 0,
      },
      6,
    ),
  'six, and goods to give back': () =>
    rich({ step: { kind: 'discard', owes: { [ANA]: 30 } } }, 6),
  'the second of a pair': () => rich({ second: true }, 6),
  'the open sky': () => rich({}, 4, onShores),
  'the storm or the raider': () => rich({ step: { kind: 'storm' } }, 4, onShores),
  'the open sky for six': () => rich({}, 6, onShores),
  'a golden garden, for six': () =>
    rich(
      {
        step: { kind: 'golden', owes: { [ANA]: 2 }, number: 4, next: { kind: 'act' } },
      },
      6,
      onShores,
    ),
  'two harbours to place': () =>
    rich(
      {
        step: { kind: 'moor', next: { kind: 'act' } },
        kept: { [ANA]: [0, 3, null], [BEN]: [], [CLEO]: [], [DEV]: [] },
      },
      4,
      onLanterns,
    ),
  'the kites': () => rich({}, 4, onKites),
  'the kites, for six': () => rich({}, 6, onKites),
  'a good or a kite to take': () =>
    rich({ step: { kind: 'steal', from: [BEN], kites: [BEN] } }, 4, onKites),
  'an attack on the raiders': () => rich({}, 4, onRoost),
  'the raiders, for six': () => rich({}, 6, onRoost),
  'the wonders': () => rich({}, 4, onWonders),
  'the wonders, for six': () => rich({}, 6, onWonders),
};
/** Everything that a turn there can offer is offered. */
const onRoost: typeof begin = (players, given) =>
  atLostHome(players, 9, { ...given, route: null, circle: null });
const onWonders: typeof begin = (players, given) =>
  setSail(players, 'wonders', {
    ...given,
    wonders: {
      ...setSail(players, 'wonders').wonders,
      theatre: { by: ANA, level: 2 },
      wall: { by: BEN, level: 3 },
    },
  });
const boxes = (what: string) =>
  [...document.querySelectorAll(what)].map((el, i): [string, DOMRect] => [
    `${el.getAttribute('data-place') ?? el.getAttribute('aria-label') ?? el.textContent} ${i}`,
    el.getBoundingClientRect(),
  ]);

describe.each(SCREENS)('a table at %i×%i', (width, height) => {
  it.each(Object.entries(MOMENTS))('has room for %s', async (_, make) => {
    await page.viewport(width, height);
    const state = make();
    const { screen } = await renderTable(entry, seenBy(state));
    await expect.element(screen.getByRole('group', { name: 'Your goods' })).toBeVisible();
    await document.fonts.ready;
    await settled();
    const banners = boxes('[data-place="banner"]');
    expect(banners).toHaveLength(state.players.length);
    // What a cloth says stays on it.
    for (const cloth of document.querySelectorAll('[data-place="cloth"]')) {
      const { left, right, bottom } = cloth.getBoundingClientRect();
      for (const part of cloth.querySelectorAll(
        'b, [data-place="holds"] > *, [data-place="kites"]',
      )) {
        const box = part.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(left - 1);
        expect(box.right).toBeLessThanOrEqual(right + 1);
        expect(box.bottom).toBeLessThanOrEqual(bottom);
      }
    }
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
      ...boxes('[data-place="next"], [data-place="spare"], [data-place="map-knob"]'),
    ];
    if (back.length === 0) things.push(...goods);
    expect(clashes(things)).toEqual([]);
    expect(outside(things, width, height)).toEqual([]);
    // What a finger must hit.
    for (const [name, box] of things.filter(
      (thing) =>
        !/^(say|next|spare)/.test(thing[0]) &&
        (back.length > 0 || !goods.includes(thing)),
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

  it('shows the wonders, and all of the list can be reached', async () => {
    await page.viewport(width, height);
    const { screen } = await renderTable(entry, seenBy(rich({}, 6, onWonders)));
    const knob = () => document.querySelector<HTMLElement>('[data-place="map-knob"]');
    await expect.poll(knob).not.toBeNull();
    knob()?.click();
    await expect.element(screen.getByText('Wonders of the Sky')).toBeVisible();
    await settled();
    const [panel] = boxes('[data-place="panel"]');
    if (panel === undefined) throw new Error('the panel is there');
    expect(outside([panel], width, height)).toEqual([]);
    const parts = boxes('[data-place="panel"] li > *');
    expect(parts.length).toBeGreaterThan(20);
    for (const [label, box] of parts) {
      expect(box.left, label).toBeGreaterThanOrEqual(panel[1].left - 1);
      expect(box.right, label).toBeLessThanOrEqual(panel[1].right + 1);
    }
    expect(clashes(parts)).toEqual([]);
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

it.each(SCREENS)(
  'stacks goods and cards only where six hang, at %i×%i',
  async (width, height) => {
    await page.viewport(width, height);
    await renderTable(entry, seenBy(rich()));
    await expect.poll(() => boxes('[data-place="holds"]').length).toBe(4);
    for (const holds of document.querySelectorAll('[data-place="holds"]'))
      expect(getComputedStyle(holds).flexDirection).toBe('row');
  },
);
