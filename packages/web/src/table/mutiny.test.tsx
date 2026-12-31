import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';

import { playTable, renderTable } from '../test/crowd';
import { act, begin, entry, lose, pass, played, seenBy } from '../test/mutiny-room';

afterEach(() => page.viewport(414, 896));

const ANA = 'seat_ana';
const BEN = 'seat_bartholomew';
const CLEO = 'seat_cleo';

/** Ben begins, with a quartermaster and a saboteur. */
const bens = (players = 4) => ({
  ...begin(players, {
    crew: {
      [ANA]: ['quartermaster', 'envoy'],
      [BEN]: ['quartermaster', 'saboteur'],
      [CLEO]: ['engineer', 'envoy'],
    },
    cells: { [BEN]: 7 },
  }),
  turn: BEN,
});
/** Ana begins, with the same. */
const anas = (players = 4, cells = 7) => ({
  ...bens(players),
  turn: ANA,
  cells: { ...bens(players).cells, [ANA]: cells },
});

type Screen = Awaited<ReturnType<typeof playTable>>['screen'];
const button = (screen: Screen, name: string | RegExp) =>
  screen.getByRole('button', { name, exact: typeof name === 'string' });
const question = (screen: Screen, name: string) =>
  screen.getByRole('heading', { name, exact: true });

describe('your turn', () => {
  it('offers what you can pay for, and marks what is true', async () => {
    const { screen } = await playTable(entry, played(anas(4, 2)));
    await expect.element(question(screen, 'Your turn')).toBeVisible();
    await expect.element(button(screen, /^Income/)).toBeEnabled();
    await expect.element(button(screen, /^Sabotage/)).toBeDisabled();
    await expect.element(button(screen, /^Airlock/)).toBeDisabled();
    const mine = screen.getByRole('img', { name: 'You have this character' });
    expect(mine.elements().map((dot) => dot.closest('button')?.textContent)).toEqual([
      expect.stringMatching(/^Tax/),
      expect.stringMatching(/^Exchange/),
    ]);
  });

  it('only offers the airlock with ten cells', async () => {
    const { screen } = await playTable(entry, played(anas(4, 10)));
    await expect
      .element(question(screen, 'You have 10 cells or more: use the airlock'))
      .toBeVisible();
    await expect.element(button(screen, /^Airlock/)).toBeEnabled();
    await expect.element(button(screen, /^Income/)).toBeDisabled();
  });

  it('asks to whom, and can be thought over', async () => {
    const { screen } = await playTable(entry, played(anas()));
    await button(screen, /^Steal/).click();
    await expect.element(question(screen, 'Steal: who?')).toBeVisible();
    await expect.element(button(screen, 'Choose Cleo')).toBeVisible();
    await button(screen, 'Back').click();
    await expect.element(question(screen, 'Your turn')).toBeVisible();
    expect(button(screen, 'Choose Cleo').elements()).toEqual([]);
    await button(screen, /^Steal/).click();
    await button(screen, 'Choose Cleo').click();
    await expect.element(screen.getByText('You steal from Cleo').first()).toBeVisible();
    await expect.element(screen.getByText(/^Waiting for/)).toBeVisible();
  });

  it('never asks whom when there is only one', async () => {
    const { screen } = await playTable(entry, played(anas(2)));
    await button(screen, /^Steal/).click();
    await expect
      .element(screen.getByText('You steal from Bartholomew').first())
      .toBeVisible();
  });

  it('forgets whom you were about to choose when time was up', async () => {
    const { screen, others } = await playTable(entry, played(anas()));
    await button(screen, /^Steal/).click();
    await expect.element(button(screen, 'Choose Cleo')).toBeVisible();
    others((state) => act(state, ANA, { type: 'act', act: 'income' }));
    expect(button(screen, 'Choose Cleo').elements()).toEqual([]);
    await expect.element(screen.getByText('Bartholomew’s turn')).toBeVisible();
  });

  it('can be answered only once, and again when the connection was lost with it', async () => {
    const { screen, connect } = await playTable(entry, played(anas()), {
      answersIn: 60_000,
    });
    await button(screen, /^Income/).click();
    await expect.element(button(screen, /^Tax/)).toBeDisabled();
    connect(false);
    await expect.element(button(screen, /^Tax/)).toBeDisabled();
    connect(true);
    await expect.element(button(screen, /^Tax/)).toBeEnabled();
  });
});

describe('two players', () => {
  it('are told why whoever starts has less', async () => {
    const start = begin(2);
    const { screen, others } = await playTable(entry, played(start));
    await expect.element(question(screen, 'You start, with 1 cell')).toBeVisible();
    others((state) => act(state, ANA, { type: 'act', act: 'income' }));
    await expect.element(screen.getByText('Bartholomew’s turn')).toBeVisible();
    others((state) => act(state, BEN, { type: 'act', act: 'income' }));
    await expect.element(question(screen, 'Your turn')).toBeVisible();
  });

  it('are told so too when the other one starts', async () => {
    const { screen } = await playTable(entry, played({ ...begin(2), turn: BEN }));
    await expect
      .element(screen.getByText('Bartholomew starts, with 1 cell'))
      .toBeVisible();
  });
});

describe('a claim', () => {
  it('shows who it is, then asks whether you believe it', async () => {
    const { screen, others } = await playTable(entry, played(bens()));
    await expect.element(screen.getByText('Bartholomew’s turn')).toBeVisible();
    others((state) => act(state, BEN, { type: 'act', act: 'tax' }));
    expect(button(screen, 'Challenge').elements()).toEqual([]);
    await expect.element(question(screen, 'Do you believe Bartholomew?')).toBeVisible();
    await button(screen, 'Let it pass').click();
    await expect.element(screen.getByText('Waiting for Cleo and Dev')).toBeVisible();
  });

  it('costs you a crew member when you were wrong', async () => {
    const start = act(bens(), BEN, { type: 'act', act: 'tax' });
    const { screen, others } = await playTable(entry, played(start));
    await button(screen, 'Challenge').click();
    await expect
      .element(screen.getByText('Bartholomew must show the Quartermaster'))
      .toBeVisible();
    others((state) => act(state, BEN, { type: 'show', yes: true }));
    await expect.element(screen.getByText('True', { exact: true })).toBeVisible();
    await expect
      .element(question(screen, 'Choose which crew member you lose'))
      .toBeVisible();
    await screen
      .getByRole('group', { name: 'Your crew' })
      .getByRole('button', { name: 'Envoy' })
      .click();
    await expect
      .element(screen.getByText('You lose the Envoy', { exact: true }))
      .toBeVisible();
    await expect
      .element(
        screen
          .getByRole('group', { name: 'Your crew' })
          .getByRole('img', { name: 'Envoy, lost' }),
      )
      .toBeVisible();
  });

  it('is only shown by you when you want to', async () => {
    const start = act(act(anas(), ANA, { type: 'act', act: 'tax' }), BEN, {
      type: 'challenge',
      of: ANA,
    });
    const { screen } = await playTable(entry, played(start));
    await expect.element(question(screen, 'Bartholomew challenges you')).toBeVisible();
    await expect.element(button(screen, 'Don’t show it, and lose')).toBeVisible();
    await button(screen, 'Show it').click();
    await expect.element(screen.getByText('True', { exact: true })).toBeVisible();
  });

  it('cannot be shown when it was a bluff', async () => {
    const start = act(act(anas(), ANA, { type: 'act', act: 'steal', at: BEN }), CLEO, {
      type: 'challenge',
      of: ANA,
    });
    const { screen } = await playTable(entry, played(start));
    await expect.element(button(screen, 'It was a bluff')).toBeVisible();
    expect(button(screen, 'Show it').elements()).toEqual([]);
  });
});

describe('a block', () => {
  it('offers whoever can stop it, also those you do not have', async () => {
    const start = pass(act(bens(), BEN, { type: 'act', act: 'steal', at: ANA }));
    const { screen } = await playTable(entry, played(start));
    await expect.element(question(screen, 'Do you stop it?')).toBeVisible();
    await expect.element(button(screen, /^Block as Smuggler/)).toBeVisible();
    await button(screen, /^Block as Envoy/).click();
    await expect.element(screen.getByText('You block', { exact: true })).toBeVisible();
    await expect.element(screen.getByText(/^Waiting for/)).toBeVisible();
  });

  it('can be challenged one by one when several stop the same supply drop', async () => {
    let start = act(anas(5), ANA, { type: 'act', act: 'supply' });
    for (const id of [BEN, CLEO])
      start = act(start, id, { type: 'block', who: 'quartermaster' });
    start = pass(start);
    const { screen } = await playTable(entry, played(start));
    await expect.element(question(screen, 'Whom do you challenge?')).toBeVisible();
    await expect.element(button(screen, 'Challenge Bartholomew')).toBeVisible();
    await button(screen, 'Challenge Cleo').click();
    await expect
      .element(screen.getByText('Cleo must show the Quartermaster'))
      .toBeVisible();
  });
});

describe('cards to choose from', () => {
  it('need as many as you are to keep', async () => {
    const start = pass(act(anas(), ANA, { type: 'act', act: 'exchange' }));
    const { screen } = await playTable(entry, played(start));
    const sheet = screen.getByRole('region', { name: 'Exchange' });
    await expect.element(sheet).toHaveFocus();
    const keep = sheet.getByRole('button', { name: 'Keep', exact: true });
    await expect.element(keep).toBeDisabled();
    const cards = sheet.getByRole('button', { pressed: false });
    await cards.nth(3).click();
    await cards.nth(1).click();
    await expect.element(keep).toBeEnabled();
    await keep.click();
    await expect.element(sheet).not.toBeInTheDocument();
    await expect.element(screen.getByText('Bartholomew’s turn')).toBeVisible();
  });

  it('let two players choose whom they begin with', async () => {
    const start = begin(2, { options: { pick: true } });
    const { screen, others } = await playTable(entry, played(start));
    const sheet = screen.getByRole('region', { name: 'Choose your first crew member' });
    await sheet.getByRole('button', { name: 'Engineer' }).click();
    await sheet.getByRole('button', { name: 'Smuggler' }).click();
    await expect
      .element(sheet.getByRole('button', { name: 'Smuggler', pressed: true }))
      .toBeVisible();
    await sheet.getByRole('button', { name: 'Take', exact: true }).click();
    await expect.element(screen.getByText('Waiting for Bartholomew')).toBeVisible();
    others((state) => act(state, BEN, { type: 'pick', who: 'envoy' }));
    await expect
      .element(
        screen
          .getByRole('group', { name: 'Your crew' })
          .getByRole('img', { name: 'Smuggler' }),
      )
      .toBeVisible();
  });
});

describe('the slip', () => {
  it('opens at any time, and closes with a tap or Escape', async () => {
    const start = act(bens(), BEN, { type: 'act', act: 'tax' });
    const { screen } = await playTable(entry, played(start));
    const slip = button(screen, 'Actions');
    const table = screen.getByRole('table', { name: 'Always available' });
    expect(table.elements()).toEqual([]);
    await slip.click();
    await expect.element(table).toBeVisible();
    await expect.element(slip).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => table.elements()).toEqual([]);
    await slip.click();
    await table.click();
    await expect.poll(() => table.elements()).toEqual([]);
  });
});

describe('news that changes nothing about the question', () => {
  /** Someone's connection comes and goes: everything is sent again. */
  const again = <S extends object>(state: S): S => ({ ...state });

  it('leaves the buttons, and where the keyboard is, as they are', async () => {
    const start = act(bens(), BEN, { type: 'act', act: 'tax' });
    const { screen, others } = await playTable(entry, played(start));
    await expect.element(button(screen, 'Challenge')).toBeEnabled();
    const before = button(screen, 'Challenge').element() as HTMLElement;
    before.focus();
    others(again);
    others((state) => act(state, CLEO, { type: 'pass' }));
    expect(document.activeElement).toBe(before);
  });

  it('leaves you choosing to whom', async () => {
    const { screen, others } = await playTable(entry, played(anas()));
    await button(screen, /^Steal/).click();
    await expect.element(button(screen, 'Choose Cleo')).toBeVisible();
    others(again);
    await expect.element(question(screen, 'Steal: who?')).toBeVisible();
    await expect.element(button(screen, 'Choose Cleo')).toBeVisible();
  });

  it('leaves the cards you chose', async () => {
    const start = pass(act(anas(), ANA, { type: 'act', act: 'exchange' }));
    const { screen, others } = await playTable(entry, played(start));
    const sheet = screen.getByRole('region', { name: 'Exchange' });
    await sheet.getByRole('button', { pressed: false }).nth(2).click();
    others(again);
    await expect.element(sheet.getByRole('button', { pressed: true })).toBeVisible();
  });

  it('leaves your answer in reach while someone else’s block is shown', async () => {
    const start = act(bens(5), BEN, { type: 'act', act: 'supply' });
    const { screen, others } = await playTable(entry, played(start));
    const block = button(screen, /^Block as Quartermaster/);
    await expect.element(block).toBeEnabled();
    const before = block.element();
    others((state) => act(state, CLEO, { type: 'block', who: 'quartermaster' }));
    expect(block.element()).toBe(before);
    await expect.element(block).toBeEnabled();
  });
});

it('goes on with the keyboard from one question to the next', async () => {
  const { screen } = await playTable(entry, played(anas()));
  await expect.element(button(screen, /^Steal/)).toBeEnabled();
  (button(screen, /^Steal/).element() as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.element(screen.getByRole('region', { name: 'Steal: who?' })).toHaveFocus();
});

it('keeps asking to whom until your answer has arrived', async () => {
  const { screen } = await playTable(entry, played(anas()), { answersIn: 1_500 });
  await button(screen, /^Steal/).click();
  await button(screen, 'Choose Cleo').click();
  await expect.element(question(screen, 'Steal: who?')).toBeVisible();
  await expect.element(button(screen, 'Back')).toBeDisabled();
  await expect.element(screen.getByText('You steal from Cleo').first()).toBeVisible();
});

it('says whether it was true also to those who asked for less motion', async () => {
  await commands.reducedMotion(true);
  onTestFinished(() => commands.reducedMotion(false));
  const start = act(act(bens(), BEN, { type: 'act', act: 'tax' }), CLEO, {
    type: 'challenge',
    of: BEN,
  });
  const { screen, others } = await playTable(entry, played(start));
  await expect.element(screen.getByText(/must show/)).toBeVisible();
  others((state) => act(state, BEN, { type: 'show', yes: false }));
  const verdict = screen.getByText('Bluff', { exact: true });
  await expect.element(verdict).toBeVisible();
  expect(getComputedStyle(verdict.element()).opacity).toBe('1');
  expect(
    screen.getByText('Bartholomew doesn’t show the Quartermaster').elements(),
  ).toHaveLength(1);
});

const last = () => {
  let state = act(anas(2, 14), ANA, { type: 'act', act: 'airlock', at: BEN });
  state = lose(state, BEN);
  return act(state, BEN, { type: 'act', act: 'income' });
};
const end = (state: ReturnType<typeof last>) =>
  act(state, ANA, { type: 'act', act: 'airlock', at: BEN });

describe('the end', () => {
  it.each([
    ['', false],
    [', also with less motion', true],
  ])('plays on the bridge before the result%s', async (_, calm) => {
    await commands.reducedMotion(calm);
    onTestFinished(() => commands.reducedMotion(false));
    const { screen, others } = await playTable(entry, played(last()));
    await expect.element(question(screen, 'Your turn')).toBeVisible();
    others(end);
    await expect
      .element(screen.getByText(/^The .+ goes out of the airlock$/))
      .toBeVisible();
    await expect
      .element(screen.getByText('Bartholomew is out of the game'))
      .toBeVisible();
    await expect
      .poll(() => document.querySelector('[data-ending] h2')?.textContent)
      .toBe('The bridge is yours');
    expect(button(screen, 'Rematch').elements()).toEqual([]);
    await expect.element(button(screen, 'Rematch')).toBeVisible();
    await expect
      .element(screen.getByRole('heading', { name: 'The bridge is yours' }))
      .toBeVisible();
    await expect.poll(() => document.querySelector('[data-ending] h2')).toBeNull();
    others((state) => ({ ...state }));
    expect(document.querySelector('[data-ending] h2')).toBeNull();
  });

  it('is not played again for who comes back later', async () => {
    const { screen } = await playTable(entry, played(end(last())));
    await expect.element(button(screen, 'Rematch')).toBeVisible();
    expect(document.querySelector('[data-ending]')).toBeNull();
  });
});

describe('the result, once whoever won has left the table', () => {
  /** Ben looks at it, and Ana is gone once `left`. */
  const looking = (left: boolean) => {
    const seen = seenBy(end(last()), BEN);
    const scores = [{ number: 1, players: seen.seats, winners: [ANA], summary: null }];
    const view = { ...seen, scores };
    return left ? { ...view, seats: view.seats.filter(({ id }) => id !== ANA) } : view;
  };

  it('still says who it was to those who saw it', async () => {
    const { screen, others } = await playTable(entry, {
      start: false,
      view: looking,
      move: (left) => left,
    });
    const title = screen.getByRole('heading', { name: 'Ana takes the bridge' });
    await expect.element(title).toBeVisible();
    others(() => true);
    await expect.element(title).toBeVisible();
  });

  it('says who it was to who comes later, too', async () => {
    const { screen } = await renderTable(entry, looking(true));
    const title = screen.getByRole('heading', { name: 'Ana takes the bridge' });
    await expect.element(title).toBeVisible();
  });

  it('says that it is over once nobody knows any more', async () => {
    const { screen } = await renderTable(entry, { ...looking(true), scores: [] });
    await expect
      .element(screen.getByRole('heading', { name: 'The station has a new commander' }))
      .toBeVisible();
  });
});

describe('someone who watches', () => {
  it('is asked nothing, and sees nobody’s crew', async () => {
    const start = act(bens(), BEN, { type: 'act', act: 'tax' });
    const { screen } = await renderTable(entry, seenBy(start, null));
    await expect.element(screen.getByText('Waiting for Cleo, Dev and Ana')).toBeVisible();
    expect(button(screen, 'Challenge').elements()).toEqual([]);
    expect(screen.getByRole('group', { name: 'Your crew' }).elements()).toEqual([]);
    await expect.element(button(screen, 'Actions')).toBeVisible();
  });
});
