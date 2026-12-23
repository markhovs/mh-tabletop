import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { clashes, renderTable, settled } from '../test/crowd';
import { act, begin, entry, idsOf, pass, type State, seenBy } from '../test/mutiny-room';
import { outside, SCREENS } from '../test/shootout-room';

afterEach(() => page.viewport(414, 896));

const ANA = 'seat_ana';
const BEN = 'seat_bartholomew';

/** Everything on the bridge that must stay apart, by name. */
const placed = () =>
  [...document.querySelectorAll('[data-place], [data-seat-anchor]')].map(
    (el): [string, DOMRect] => [
      el.getAttribute('data-place') ?? el.getAttribute('data-seat-anchor') ?? '',
      el.getBoundingClientRect(),
    ],
  );

/** What the frame has at the bottom, which the slip's button may not cover. */
const corners = (screen: Awaited<ReturnType<typeof renderTable>>['screen']) =>
  ['Chat', 'Log'].map((name): [string, DOMRect] => [
    name,
    screen
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .element()
      .getBoundingClientRect(),
  ]);

/** The hardest there is to fit: everyone rich, and as much to say as can be. */
const rich = (players: number): State =>
  begin(players, {
    cells: Object.fromEntries(idsOf(players).map((id) => [id, 12])),
    crew: { [ANA]: ['quartermaster', 'envoy'] },
  });
const MOMENTS: Readonly<Record<string, (players: number) => State>> = {
  'your turn': rich,
  'someone else’s turn': (players) => ({ ...rich(players), turn: BEN }),
  'a claim': (players) =>
    act(
      { ...rich(players), turn: BEN, cells: { ...rich(players).cells, [BEN]: 7 } },
      BEN,
      {
        type: 'act',
        act: 'steal',
        at: ANA,
      },
    ),
  'a block': (players) => pass(MOMENTS['a claim']?.(players) ?? rich(players)),
  'a proof': (players) =>
    act(
      act({ ...rich(players), cells: { ...rich(players).cells, [ANA]: 9 } }, ANA, {
        type: 'act',
        act: 'tax',
      }),
      BEN,
      { type: 'challenge', of: ANA },
    ),
  // Everyone else stops the same supply drop.
  'several blocks': (players) =>
    idsOf(players)
      .slice(1)
      .reduce(
        (state, id) => act(state, id, { type: 'block', who: 'quartermaster' }),
        act({ ...rich(players), cells: { ...rich(players).cells, [ANA]: 9 } }, ANA, {
          type: 'act',
          act: 'supply',
        }),
      ),
  'crew to lose': (players) =>
    act({ ...rich(players), turn: BEN }, BEN, { type: 'act', act: 'airlock', at: ANA }),
};

describe.each(SCREENS)('a bridge at %i×%i', (width, height) => {
  it.each(
    [2, 4, 6].flatMap((players) =>
      Object.entries(MOMENTS).map(([what, make]) => [players, what, make] as const),
    ),
  )('has room for %i and %s', async (players, _, make) => {
    await page.viewport(width, height);
    const { screen } = await renderTable(entry, seenBy(make(players)));
    await expect.element(screen.getByRole('button', { name: 'Actions' })).toBeVisible();
    await document.fonts.ready;
    await settled();
    const things = placed();
    expect(things.length).toBeGreaterThanOrEqual(players + 2);
    expect(clashes([...things, ...corners(screen)])).toEqual([]);
    expect(outside(things, width, height)).toEqual([]);
    for (const target of document.querySelectorAll('[data-table] button')) {
      const box = target.getBoundingClientRect();
      expect(
        Math.min(box.width, box.height),
        target.textContent ?? '',
      ).toBeGreaterThanOrEqual(40);
    }
    for (const seat of document.querySelectorAll(
      '[role="group"][aria-label$="’s crew"]',
    )) {
      const { right } = seat.getBoundingClientRect();
      for (const part of seat.querySelectorAll('*'))
        expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(right + 0.5);
    }
  });

  it('has the button in reach when you choose from cards', async () => {
    await page.viewport(width, height);
    const start = pass(
      act({ ...rich(4), cells: { ...rich(4).cells, [ANA]: 2 } }, ANA, {
        type: 'act',
        act: 'exchange',
      }),
    );
    for (const [state, name] of [
      [start, 'Keep'],
      [begin(2, { options: { pick: true } }), 'Take'],
    ] as const) {
      const { screen } = await renderTable(entry, seenBy(state));
      const button = screen.getByRole('button', { name, exact: true });
      await expect.element(button).toBeVisible();
      await document.fonts.ready;
      await settled();
      const sheet = document.querySelector('[data-place="choose"]');
      if (sheet === null) throw new Error('the cards are on a sheet');
      const things = [
        ...sheet.querySelectorAll('button, h2, p'),
        screen.getByRole('button', { name: 'Actions' }).element(),
      ].map((el, i): [string, DOMRect] => [
        `${el.textContent} ${i}`,
        el.getBoundingClientRect(),
      ]);
      expect(outside(things, width, height)).toEqual([]);
      expect(clashes(things)).toEqual([]);
      await screen.unmount();
    }
  });
});
