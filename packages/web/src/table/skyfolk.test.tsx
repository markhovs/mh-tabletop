import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';

import { cornerAt, planOf } from '../../../../games/skyfolk/src/maps';
import { hear } from '../../../../games/skyfolk/src/ui/sound/play';
import { playTable, renderTable } from '../test/crowd';
import {
  ANA,
  act,
  atLostHome,
  BEN,
  begin,
  CLEO,
  DEV,
  entry,
  played,
  type State,
  seenBy,
  setSail,
} from '../test/skyfolk-room';
import { World } from '../test/still-island';

vi.mock(
  '../../../../games/skyfolk/src/ui/world/world',
  () => import('../test/still-island'),
);

vi.mock('../../../../games/skyfolk/src/ui/sound/play', { spy: true });

afterEach(() => page.viewport(414, 896));

type Screen = Awaited<ReturnType<typeof playTable>>['screen'];
const button = (screen: Screen, name: string | RegExp) =>
  screen.getByRole('button', { name, exact: typeof name === 'string' });
const places = (screen: Screen) =>
  screen.getByRole('group', { name: 'Places to choose from' }).getByRole('button');
/** What the sign says. */
const sign = (screen: Screen) =>
  screen.getByRole('status').filter({ hasNot: page.getByText('Raising the island…') });
const held = (screen: Screen, count: number, good: string) =>
  screen
    .getByRole('group', { name: 'Your goods' })
    .getByRole('img', { name: `${count} ${good}` });

const rich = (given: Partial<State> = {}) =>
  begin(3, {
    ...given,
    hands: { [ANA]: [3, 3, 3, 3, 3], [BEN]: [0, 2, 0, 0, 0], [CLEO]: [0, 0, 1, 0, 0] },
  });

/** From here on time only passes when told to, however slow the machine is. */
function stopTime() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}
const pass = (ms: number) => flushSync(() => vi.advanceTimersByTime(ms));
/** Lets time pass, bit by bit, until something is true that may only be so for a moment. */
async function until(what: () => boolean) {
  for (let ms = 0; ms < 30_000; ms += 50) {
    if (what()) return;
    pass(50);
    // What was drawn may start the next thing.
    await new Promise((done) => requestAnimationFrame(done));
  }
  throw new Error('it never came');
}
const seen = (text: string | RegExp) => () => page.getByText(text).elements().length > 0;

describe('your turn', () => {
  it('rolls the dice, and then asks what you do', async () => {
    const { screen } = await playTable(
      entry,
      played(begin(3, { step: { kind: 'roll' }, rolled: false })),
    );
    await expect.element(button(screen, 'Roll')).toBeEnabled();
    stopTime();
    await button(screen, 'Roll').click();
    // Nothing tells what they show before they lie there.
    await until(seen('The dice are rolling…'));
    const dice = screen.getByRole('img', { name: /^The dice show/ });
    expect(dice.elements()).toEqual([]);
    await until(() => dice.elements().length > 0);
    await until(() => button(screen, 'Roll').elements().length === 0);
  });

  it('starts with a throw of yours for the first turn', async () => {
    const thrown = { [BEN]: [6, 5] } as Record<string, [number, number]>;
    const { screen } = await playTable(
      entry,
      played(
        begin(3, {
          turns: 0,
          step: { kind: 'first', round: 0, among: [ANA, BEN, CLEO], thrown },
        }),
      ),
    );
    await expect
      .element(screen.getByText('Roll the dice: the highest goes first.'))
      .toBeVisible();
    await expect.element(button(screen, /^Bartholomew.*: rolled 11$/)).toBeVisible();
    await button(screen, 'Roll').click();
    await expect.element(button(screen, /^You: rolled \d+$/)).toBeVisible();
    await expect.element(screen.getByText('Waiting for Cleo to roll.')).toBeVisible();
    expect(button(screen, 'Roll').elements()).toEqual([]);
  });

  it('builds where you choose, by keyboard alone', async () => {
    const { screen } = await playTable(entry, played(rich()));
    await expect.element(button(screen, 'Bridge')).toBeEnabled();
    (button(screen, 'Bridge').element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => places(screen).elements().length).toBeGreaterThan(3);
    (places(screen).elements()[0] as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Bridge at/);
    await userEvent.keyboard('{Enter}');
    await expect.element(held(screen, 2, 'bloomwood')).toBeVisible();
    await expect.element(held(screen, 2, 'amber')).toBeVisible();
    expect(places(screen).elements()).toEqual([]);
  });

  it('says what is missing, and has the trade for it ready', async () => {
    const start = begin(3, { hands: { [ANA]: [0, 4, 0, 0, 0] } });
    const { screen } = await playTable(entry, played(start));
    await button(screen, /^Bridge/).click();
    await expect
      .element(screen.getByText('A bridge still needs 1 bloomwood.'))
      .toBeVisible();
    await expect.element(screen.getByText('+1', { exact: true })).toBeVisible();
    await button(screen, 'Give the supply 4 amber').click();
    await button(screen, 'Trade with the supply').click();
    await expect.element(held(screen, 1, 'bloomwood')).toBeVisible();
    await expect.element(held(screen, 0, 'amber')).toBeVisible();
  });
});

describe('on the open sky', () => {
  const sky = (given: Partial<State> = {}) =>
    setSail(4, 'shores', { ...given, hands: { [ANA]: [3, 3, 3, 3, 3] } });

  const take = async (screen: Screen) => {
    await expect.element(places(screen).first()).toBeVisible();
    (places(screen).first().element() as HTMLElement).click();
  };

  it('builds an airship, and moves another one', async () => {
    const { screen } = await playTable(entry, played(sky()));
    await button(screen, 'Airship').click();
    await take(screen);
    await button(screen, 'Build').click();
    await expect.element(held(screen, 2, 'bloomwood')).toBeVisible();
    await expect.element(held(screen, 2, 'silk')).toBeVisible();
    await button(screen, 'Airship').click();
    await button(screen, 'Move one').click();
    // A tap on one of yours is enough to pick it.
    await expect.element(places(screen).first()).toHaveAccessibleName(/^Airship at/);
    await take(screen);
    await expect.element(screen.getByText('Where should it fly?')).toBeVisible();
    await take(screen);
    await button(screen, 'Fly there').click();
    await expect.element(button(screen, 'End turn')).toBeVisible();
    await expect.element(held(screen, 2, 'silk')).toBeVisible();
    // Only one a turn.
    await button(screen, 'Airship').click();
    await expect.element(button(screen, 'Back')).toBeVisible();
    expect(button(screen, 'Move one').elements()).toEqual([]);
  });

  it('sends the raider, or sends it away', async () => {
    const start = sky({ step: { kind: 'storm' } });
    const { screen } = await playTable(entry, played(start));
    await button(screen, 'The raider').click();
    await expect.element(button(screen, 'Send it away')).toBeVisible();
    await button(screen, 'Back').click();
    await button(screen, 'The storm').click();
    await expect.element(places(screen).first()).toBeVisible();
    expect(button(screen, 'Send it away').elements()).toEqual([]);
    await button(screen, 'Back').click();
    await button(screen, 'The raider').click();
    await button(screen, 'Send it away').click();
    await expect.element(button(screen, 'End turn')).toBeVisible();
  });

  it('gives any goods at a golden garden', async () => {
    const start = sky({
      step: { kind: 'golden', owes: { [ANA]: 2 }, number: 4, next: { kind: 'act' } },
    });
    const { screen } = await playTable(entry, played(start));
    await expect.element(button(screen, 'Take')).toBeDisabled();
    const goods = screen.getByRole('group', { name: 'Your goods' }).getByRole('button');
    await goods.nth(1).click();
    await goods.nth(4).click();
    await button(screen, 'Take').click();
    await expect.element(button(screen, 'End turn')).toBeVisible();
    await expect.element(held(screen, 4, 'amber')).toBeVisible();
    await expect.element(held(screen, 4, 'skyglass')).toBeVisible();
  });
});

describe('on the maps with raiders and wonders', () => {
  const RICH: State['hands'] = { [ANA]: [3, 3, 3, 3, 3] };
  const ready = (stormships: number) => atLostHome(4, stormships, { hands: RICH });

  it('asks once more before an attack, which ends the turn', async () => {
    const { screen } = await playTable(entry, played(ready(2)));
    await expect.element(button(screen, /^You: .*2 stormships/)).toBeVisible();
    await button(screen, 'Attack').click();
    await expect.element(screen.getByText(/Attack with 2 stormships\?/)).toBeVisible();
    await button(screen, 'Back').click();
    await expect.element(button(screen, 'End turn')).toBeVisible();
    await button(screen, 'Attack').click();
    await button(screen, 'Attack').click();
    await expect.element(button(screen, 'End turn')).not.toBeInTheDocument();
  });

  it('makes a stormship with a card, once there is an airship for it', async () => {
    const card = { kind: 'stormcaller', turn: 1 } as const;
    const with3 = {
      ...ready(0),
      cards: { [ANA]: [card], [BEN]: [], [CLEO]: [], [DEV]: [] },
    };
    const { screen } = await playTable(entry, played(with3));
    await button(screen, 'Cards: 1').click();
    await button(screen, 'Play Stormcaller').click();
    await expect.element(button(screen, /^You: .*1 stormship/)).toBeVisible();
  });

  it('tells about a lost home when it is tapped', async () => {
    const { screen } = await playTable(entry, played(ready(1)));
    const homes = screen
      .getByRole('group', { name: 'Homes that raiders hold' })
      .getByRole('button');
    await expect.element(homes.first()).toBeInTheDocument();
    expect(homes.elements()).toHaveLength(4);
    (
      screen.getByRole('button', { name: /^Your lost home/ }).element() as HTMLElement
    ).click();
    await expect.element(sign(screen).getByText(/with 3 of 3 lairs left/)).toBeVisible();
  });

  it('lets you choose a wonder and build it from its list', async () => {
    const [stone] = planOf('wonders-4')?.wonders?.stones.wall ?? [];
    if (stone === undefined) throw new Error('the wall has a stone');
    const corner = cornerAt('wonders-4', stone);
    const start = setSail(4, 'wonders', { hands: RICH });
    const { screen } = await playTable(
      entry,
      played({ ...start, homes: { [corner]: { by: ANA, windmill: false } } }),
    );
    await button(screen, 'Wonders').first().click();
    await button(screen, 'Choose the Long Wall').click();
    await expect.element(screen.getByText('You build this one')).toBeVisible();
    await button(screen, 'Build step 1').click();
    await expect.element(button(screen, /^You: .*wonder at step 1 of 4/)).toBeVisible();
    await expect.element(button(screen, 'Build step 2')).toBeVisible();
  });
});

describe('on the maps with lanterns and kites', () => {
  const HANDS: State['hands'] = {
    [ANA]: [3, 3, 3, 3, 3],
    [BEN]: [0, 2, 0, 0, 0],
    [DEV]: [0, 0, 0, 0, 0],
  };
  const flying = (given: Partial<State> = {}) =>
    setSail(4, 'kites', {
      kites: { [ANA]: 1, [BEN]: 2, [CLEO]: 0, [DEV]: 1 },
      ...given,
      hands: HANDS,
    });

  it('says how many kites a village has, and counts the spare ones', async () => {
    const { screen } = await playTable(entry, played(flying()));
    await expect
      .element(screen.getByRole('img', { name: '10 spare kites' }))
      .toBeVisible();
    await expect.element(button(screen, /^You: .*1 kite/)).toBeVisible();
    const villages = screen.getByRole('group', { name: 'Villages' }).getByRole('button');
    await expect.element(villages.first()).toBeInTheDocument();
    expect(villages.elements()).toHaveLength(8);
    (villages.first().element() as HTMLElement).click();
    await expect.element(screen.getByText(/^5 kites left/)).toBeVisible();
  });

  it('says what lies at the small islands', async () => {
    const { screen } = await playTable(entry, played(setSail(4, 'lanterns', {})));
    const all = screen
      .getByRole('group', { name: 'What lies around the islands' })
      .getByRole('button');
    await expect.element(all.first()).toBeInTheDocument();
    expect(all.elements()).toHaveLength(18);
    expect(screen.getByRole('img', { name: /spare/ }).elements()).toEqual([]);
  });

  it('takes a good or a kite, as you like, from whom you like', async () => {
    const start = flying({
      step: { kind: 'steal', from: [BEN, DEV], kites: [BEN, DEV] },
    });
    const { screen } = await playTable(entry, played(start));
    const victim = screen
      .getByRole('group', { name: 'Who do you take something from?' })
      .getByRole('button', { name: 'Bartholomew, 2 goods, 2 kites' });
    await victim.click();
    await expect.element(button(screen, 'A good')).toBeVisible();
    await button(screen, 'Back').click();
    await victim.click();
    await button(screen, 'A kite').click();
    await expect.element(button(screen, /^You: .*2 kites/)).toBeVisible();
    await expect.element(button(screen, 'End turn')).toBeVisible();
  });

  it('takes the only thing someone has at once', async () => {
    const start = flying({
      step: { kind: 'steal', from: [BEN, DEV], kites: [BEN, DEV] },
    });
    const { screen } = await playTable(entry, played(start));
    await screen
      .getByRole('group', { name: 'Who do you take something from?' })
      .getByRole('button')
      .nth(1)
      .click();
    await expect.element(button(screen, /^You: .*2 kites/)).toBeVisible();
  });

  it('places the harbours you kept, in the order you like', async () => {
    const start = setSail(4, 'lanterns', {
      step: { kind: 'moor', next: { kind: 'act' } },
      kept: { [ANA]: [0, null], [BEN]: [], [CLEO]: [], [DEV]: [] },
    });
    const { screen } = await playTable(entry, played(start));
    await button(screen, 'Or 3 for 1').click();
    await expect.element(screen.getByText(/any 3 of a kind for 1/)).toBeVisible();
    await expect.element(places(screen).first()).toBeInTheDocument();
    (places(screen).first().element() as HTMLElement).click();
    await button(screen, 'Place').click();
    // The other one follows, or is kept where there is no more room.
    await expect
      .element(screen.getByText(/2 bloomwood for 1|^Build, trade/).first())
      .toBeVisible();
  });

  it('tells the winner of their own lost home, and the others of theirs', async () => {
    const over = {
      ...atLostHome(4, 1),
      step: { kind: 'over', winner: ANA, last: true },
    } as const;
    const own = await renderTable(entry, seenBy(over, ANA));
    await expect
      .element(own.screen.getByText('And your lost home is free again.'))
      .toBeVisible();
    await own.screen.unmount();
    const other = await renderTable(entry, seenBy(over, BEN));
    await expect
      .element(other.screen.getByText('And their lost home is free again.'))
      .toBeVisible();
  });

  it('names everyone who won when the kites are gone', async () => {
    const over = flying({
      step: { kind: 'over', winner: BEN, winners: [BEN, ANA], last: true },
    });
    const { screen } = await renderTable(entry, seenBy(over, ANA));
    await expect
      .element(screen.getByRole('heading', { name: 'You and Bartholomew win!' }))
      .toBeVisible();
    await expect
      .element(screen.getByText(/^Only 3 villages have kites left/))
      .toBeVisible();
    const rows = screen
      .getByRole('row')
      .elements()
      .map((row) => row.textContent);
    expect(rows.slice(1, 3).join()).toMatch(/You.*Bartholomew|Bartholomew.*You/);
  });
});

describe('a trade', () => {
  it('no longer counts what others proposed once your turn is over', async () => {
    const start = act(rich(), BEN, { type: 'propose', trade: [0, 1, 0, 0, -1] });
    // The next player has rolled as soon as you are done.
    const { screen } = await playTable(entry, {
      ...played(start),
      move: (state, intent): State => ({
        ...act(state, ANA, intent as object),
        rolled: true,
        step: { kind: 'act' },
      }),
    });
    await expect.element(button(screen, /^Trade ?1$/)).toBeVisible();
    await button(screen, 'End turn').click();
    await expect.element(button(screen, 'Offer a trade')).toBeVisible();
  });

  it('asks for what is missing now, not for what was missing before', async () => {
    const start = begin(3, { hands: { [ANA]: [0, 1, 1, 1, 0] } });
    await page.viewport(1180, 820);
    const { screen } = await playTable(entry, played(start));
    await button(screen, /^Bridge/).click();
    await expect
      .element(screen.getByText('You give nothing and get 1 bloomwood'))
      .toBeInTheDocument();
    await button(screen, /^Card, /).click();
    await expect
      .element(screen.getByText('You give nothing and get 1 skyglass'))
      .toBeInTheDocument();
  });

  it('says so when nobody wants it', async () => {
    const start = act(rich(), ANA, { type: 'offer', trade: [0, 1, 0, 0, -1] });
    const no = { type: 'answer', offer: start.talk.offer?.id ?? 0, yes: false };
    const { screen } = await playTable(entry, played(act(act(start, BEN, no), CLEO, no)));
    await expect.element(screen.getByText('Nobody wants this trade.')).toBeVisible();
  });

  it('goes from your offer to a deal', async () => {
    const { screen, others } = await playTable(entry, played(rich()));
    await button(screen, 'Trade').click();
    await expect.element(button(screen, 'Ask everyone')).toBeDisabled();
    await button(screen, 'Get one more amber').click();
    await button(screen, 'Give one more skyglass').click();
    await button(screen, 'Ask everyone').click();
    await expect.element(screen.getByText('thinking…').first()).toBeVisible();
    others((state) =>
      act(state, BEN, { type: 'answer', offer: state.talk.offer?.id ?? 0, yes: true }),
    );
    await button(screen, 'Trade with Bartholomew').click();
    await expect.element(held(screen, 4, 'amber')).toBeVisible();
    await expect.element(held(screen, 2, 'skyglass')).toBeVisible();
  });

  it('is seen from your side when someone else offers it', async () => {
    const start = act(rich(), ANA, { type: 'offer', trade: [0, 1, 0, 0, -1] });
    const { screen } = await playTable(entry, played(start, BEN));
    const panel = screen.getByText('Ana offers a trade').element().closest('section');
    await expect
      .element(screen.getByRole('region', { name: 'Ana offers a trade' }))
      .toHaveFocus();
    // Named for whoever can't see the pictures.
    expect(panel?.textContent).toMatch(/You get1 skyglass.*You give1 amber/);
    await button(screen, 'Yes').click();
    await expect
      .element(screen.getByText('You said yes. Now Ana chooses.'))
      .toBeVisible();
    await button(screen, 'Take it back').click();
    await expect.element(button(screen, 'Yes')).toBeVisible();
  });

  it('can’t be agreed to without the goods', async () => {
    const start = act(rich(), ANA, { type: 'offer', trade: [0, 2, 0, 0, -1] });
    const { screen } = await playTable(entry, played(start, CLEO));
    await expect
      .element(screen.getByText('You don’t have what they ask for.'))
      .toBeVisible();
    await expect.element(button(screen, 'Yes')).toBeDisabled();
    await expect.element(button(screen, 'No, thanks')).toBeEnabled();
  });
});

describe('a 7', () => {
  it('has you give back exactly as many as you must', async () => {
    const start = rich({ step: { kind: 'discard', owes: { [ANA]: 7 } } });
    const { screen } = await playTable(entry, played(start));
    const give = button(screen, 'Give back');
    await expect.element(give).toBeDisabled();
    for (const good of ['bloomwood', 'amber'])
      for (let i = 0; i < 3; i++)
        await button(screen, new RegExp(`^Give back 1 ${good}`)).click();
    await expect.element(give).toBeDisabled();
    await button(screen, /^Give back 1 silk/).click();
    await expect.element(button(screen, /^Give back 1 silk/)).toBeDisabled();
    await give.click();
    await expect.element(held(screen, 2, 'silk')).toBeVisible();
  });

  it('lets you choose whom to take from', async () => {
    const start = rich({ step: { kind: 'steal', from: [BEN, CLEO] } });
    const { screen } = await playTable(entry, played(start));
    await screen
      .getByRole('group', { name: 'Who do you take a good from?' })
      .getByRole('button', { name: 'Bartholomew, 2 goods' })
      .click();
    await expect.element(held(screen, 4, 'amber')).toBeVisible();
  });

  it('goes on when whoever you choose has nothing', async () => {
    const start = begin(3, {
      hands: { [ANA]: [1, 0, 0, 0, 0], [BEN]: [0, 0, 0, 0, 0], [CLEO]: [0, 0, 0, 0, 0] },
      step: { kind: 'steal', from: [BEN, CLEO] },
    });
    const { screen } = await playTable(entry, played(start));
    await screen
      .getByRole('group', { name: 'Who do you take a good from?' })
      .getByRole('button', { name: 'Bartholomew, 0 goods' })
      .click();
    await expect.element(button(screen, 'End turn')).toBeVisible();
  });
});

describe('the storm', () => {
  afterEach(() => {
    World.last = null;
  });
  const stormy = () => World.last?.stormy;

  it('darkens the sky until it has what it came for', async () => {
    const start = rich({ step: { kind: 'steal', from: [BEN, CLEO] } });
    const { screen } = await playTable(entry, played(start));
    const from = screen
      .getByRole('group', { name: 'Who do you take a good from?' })
      .getByRole('button', { name: 'Bartholomew, 2 goods' });
    await expect.element(from).toBeEnabled();
    await expect.poll(stormy).toBe(true);
    stopTime();
    await from.click();
    // A gust carries it over, and only then is it in your hand.
    const gust = () => document.querySelector('[data-place="gust"]') !== null;
    await until(gust);
    expect(stormy()).toBe(true);
    expect(held(screen, 4, 'amber').elements()).toEqual([]);
    await until(() => held(screen, 4, 'amber').elements().length > 0);
    await until(() => stormy() === false);
    expect(gust()).toBe(false);
  });

  it('is not there on any other turn', async () => {
    const { screen } = await playTable(entry, played(rich()));
    await expect.element(button(screen, 'Bridge')).toBeEnabled();
    await expect.poll(stormy).toBe(false);
  });

  it('is a secret until the dice lie there', async () => {
    await page.viewport(844, 390);
    const strike = vi.spyOn(World.prototype, 'strike');
    onTestFinished(() => strike.mockRestore());
    const starts = Array.from({ length: 40 }, (_, moves) =>
      rich({ step: { kind: 'roll' }, rolled: false, moves }),
    );
    const start = starts.find(
      (state) => act(state, ANA, { type: 'roll' }).step.kind === 'discard',
    );
    if (start === undefined) throw new Error('nobody rolls a 7');
    const { screen } = await playTable(entry, played(start));
    await expect.element(button(screen, 'Roll')).toBeEnabled();
    const hint = () =>
      [...document.querySelectorAll('[class*="heavy"], [class*="giving"]')].length;
    stopTime();
    await button(screen, 'Roll').click();
    await until(seen('The dice are rolling…'));
    await until(() => {
      const rolling = seen('The dice are rolling…')();
      if (rolling) {
        expect(hint()).toBe(0);
        expect(stormy()).toBe(false);
        expect(strike).not.toHaveBeenCalled();
      }
      return !rolling;
    });
    await until(() => strike.mock.calls.length > 0);
    expect(stormy()).toBe(true);
    await until(() => hint() === 2);
  });

  it('shows who has too many goods', async () => {
    const owing = begin(3, {
      step: { kind: 'discard', owes: { [BEN]: 4 } },
      happened: [{ type: 'rolled', by: ANA, dice: [3, 4] }],
      hands: { [ANA]: [1, 0, 0, 0, 0], [BEN]: [2, 2, 2, 2, 0], [CLEO]: [0, 0, 1, 0, 0] },
    });
    const { screen } = await playTable(entry, played(owing));
    const banner = (name: RegExp) => button(screen, name).element().className;
    await expect.poll(() => banner(/^Bartholomew/)).toMatch(/heavy/);
    expect(banner(/^Cleo/)).not.toMatch(/heavy/);
    await expect.poll(stormy).toBe(true);
  });
});

describe('your cards', () => {
  const cards = rich({
    cards: {
      [ANA]: [
        { kind: 'windfall', turn: 1 },
        { kind: 'moon-gate', turn: 1 },
        { kind: 'gathering', turn: 3 },
      ],
      [BEN]: [],
      [CLEO]: [],
    },
  });

  it('can be played, but not one you just bought', async () => {
    const { screen } = await playTable(entry, played(cards));
    await button(screen, 'Cards: 3').click();
    await expect.element(screen.getByText('From your next turn')).toBeVisible();
    await button(screen, 'Play Windfall').click();
    const play = button(screen, 'Play');
    await expect.element(play).toBeDisabled();
    await button(screen, 'silk, 0').click();
    await button(screen, 'silk, 1').click();
    await expect.element(button(screen, 'amber, 0')).toBeDisabled();
    await play.click();
    await expect.element(held(screen, 5, 'silk')).toBeVisible();
  });

  it('say so when they could do nothing now', async () => {
    const start = structuredClone(cards);
    start.homes = {};
    start.bridges = {};
    start.hands = {
      [ANA]: [19, 19, 19, 19, 19],
      [BEN]: [0, 0, 0, 0, 0],
      [CLEO]: [0, 0, 0, 0, 0],
    };
    start.cards = {
      ...start.cards,
      [ANA]: [
        { kind: 'windfall', turn: 1 },
        { kind: 'builders', turn: 1 },
      ],
    };
    const { screen } = await playTable(entry, played(start));
    await button(screen, 'Cards: 2').click();
    await expect.element(screen.getByText('The supply is empty')).toBeVisible();
    await expect.element(screen.getByText('No place for one now')).toBeVisible();
    expect(button(screen, /^Play /).elements()).toEqual([]);
  });

  it('are closed with Escape, back to where you were', async () => {
    const { screen } = await playTable(entry, played(cards));
    // Safari gives a button no focus when it is clicked.
    await expect.element(button(screen, 'Cards: 3')).toBeVisible();
    (button(screen, 'Cards: 3').element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(screen.getByText('Your cards')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.getByText('Your cards').elements()).toEqual([]);
    await expect.element(button(screen, 'Cards: 3')).toHaveFocus();
  });
});

it('shows each card you draw, however fast you buy', async () => {
  const start = rich({ deck: ['windfall', 'stormcaller'] });
  const { screen, others } = await playTable(entry, played(start));
  await expect.element(button(screen, 'Card')).toBeEnabled();
  stopTime();
  await button(screen, 'Card').click();
  others((state) => act(state, ANA, { type: 'buy' }));
  const big = (name: string) => () =>
    document.querySelector('[class*="big"]')?.textContent.includes(name) === true;
  await until(big('Stormcaller'));
  expect(seen('You drew a card')()).toBe(true);
  await until(big('Windfall'));
});

it('says who someone is, with their hidden points only for yourself', async () => {
  const start = rich({
    cards: { [ANA]: [{ kind: 'moon-gate', turn: 1 }], [BEN]: [], [CLEO]: [] },
  });
  const { screen } = await playTable(entry, played(start));
  await expect.element(button(screen, /^You: 3 points/)).toBeVisible();
  await screen.unmount();
  const other = await renderTable(entry, seenBy(start, BEN));
  await button(other.screen, /^Ana: 2 points, 15 goods, 1 hidden card/).click();
  await expect.element(other.screen.getByText('Pieces left')).toBeVisible();
});

describe('the end', () => {
  const homes = Object.fromEntries(
    Object.entries(begin(3).homes).map(([at, home]) => [
      at,
      { ...home, windmill: home.by === ANA },
    ]),
  );
  /** Ana has 9 points, 5 of them hidden, and the next card is a landmark. */
  const almost = rich({
    homes,
    circle: ANA,
    callers: { [ANA]: 3, [BEN]: 0, [CLEO]: 0 },
    deck: ['wind-harp'],
    cards: {
      [ANA]: (['moon-gate', 'star-dome', 'bell-tower'] as const).map((kind) => ({
        kind,
        turn: 1,
      })),
      [BEN]: [],
      [CLEO]: [],
    },
  });

  it.each([false, true])(
    'shows everyone’s points, with less motion: %s',
    async (calm) => {
      await commands.reducedMotion(calm);
      onTestFinished(() => commands.reducedMotion(false));
      const { screen } = await playTable(entry, played(almost));
      await expect.element(button(screen, 'Card')).toBeEnabled();
      stopTime();
      await button(screen, 'Card').click();
      // Part by part, up to a hidden landmark.
      const skip = button(screen, 'Show the result');
      await until(() => skip.getByText('2 windmills +4').elements().length > 0);
      await until(() => skip.getByText('Moon gate +1').elements().length > 0);
      await skip.click();
      vi.useRealTimers();
      expect(skip.elements()).toEqual([]);
      await expect
        .element(screen.getByRole('heading', { name: 'You win!' }))
        .toBeVisible();
      await expect
        .element(screen.getByText(/^Hidden landmarks revealed: Moon gate/))
        .toBeVisible();
      const row = screen.getByRole('row', { name: /^You/ });
      expect([...row.element().children].map((cell) => cell.textContent)).toEqual([
        'You',
        '0',
        '4',
        '0',
        '2',
        '4',
        '10',
      ]);
    },
  );

  it('names the winner before the result comes by itself', async () => {
    const { screen } = await playTable(entry, played(almost));
    await expect.element(button(screen, 'Card')).toBeEnabled();
    stopTime();
    await button(screen, 'Card').click();
    const ending = button(screen, 'Show the result');
    const result = screen.getByRole('heading', { name: 'You win!' });
    await until(() => ending.getByText('You win!').elements().length > 0);
    expect(result.elements()).toEqual([]);
    await until(() => result.elements().length > 0);
  });

  it('is skipped with one key, and closes what was open', async () => {
    const { screen } = await playTable(entry, played(almost));
    await button(screen, /^You: /).click();
    await expect.element(screen.getByText('Pieces left')).toBeVisible();
    stopTime();
    // The panel lies over it, but the keys still get there.
    (button(screen, 'Card').element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    const skip = button(screen, 'Show the result');
    await until(() => skip.elements().includes(document.activeElement as HTMLElement));
    expect(screen.getByText('Pieces left').elements()).toEqual([]);
    await userEvent.keyboard('{Enter}');
    vi.useRealTimers();
    await expect.element(screen.getByRole('heading', { name: 'You win!' })).toBeVisible();
  });

  it('still names whoever left before the result came', async () => {
    const over = seenBy(act(almost, ANA, { type: 'buy' }), BEN);
    const players = over.seats.map(({ id, name }) => ({ id, name }));
    const { screen } = await renderTable(entry, {
      ...over,
      seats: over.seats.filter(({ id }) => id !== ANA),
      scores: [{ number: 1, players, winners: [ANA], summary: null }],
    });
    await expect
      .element(screen.getByRole('heading', { name: 'Ana wins!' }))
      .toBeVisible();
    await expect.element(screen.getByRole('row', { name: /^Ana/ })).toBeVisible();
  });

  it('is not played again for someone who comes later', async () => {
    const over = act(almost, ANA, { type: 'buy' });
    const { screen } = await renderTable(entry, seenBy(over, BEN));
    await expect
      .element(screen.getByRole('heading', { name: 'Ana wins!' }))
      .toBeVisible();
    expect(button(screen, 'Show the result').elements()).toEqual([]);
  });
});

it('tells everyone when someone is close to winning', async () => {
  const homes = Object.fromEntries(
    Object.entries(begin(3).homes).map(([at, home]) => [
      at,
      { ...home, windmill: home.by === ANA },
    ]),
  );
  // Six points for all to see, and a third Stormcaller brings two more.
  const start = rich({
    homes: { ...homes, 0: { by: ANA, windmill: true } },
    callers: { [ANA]: 2, [BEN]: 0, [CLEO]: 0 },
    cards: { [ANA]: [{ kind: 'stormcaller', turn: 1 }], [BEN]: [], [CLEO]: [] },
  });
  const { screen } = await playTable(entry, played(start));
  await button(screen, 'Cards: 1').click();
  await expect.element(button(screen, 'Play Stormcaller')).toBeEnabled();
  stopTime();
  await button(screen, 'Play Stormcaller').click();
  await until(seen('You have 8 of 10 points'));
});

describe('a flare', () => {
  const view = () => document.querySelector('[class*="view"]') as HTMLElement;
  const tags = () => [...document.querySelectorAll<HTMLElement>('[data-place="flare"]')];
  /** On the grid of the still island. */
  const at = (hex: number) => ({
    clientX: 60 + (hex % 9) * 32,
    clientY: 220 + Math.floor(hex / 9) * 32,
  });
  const pointer = (type: string, hex: number, given: PointerEventInit = {}) =>
    flushSync(() =>
      view().dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          isPrimary: true,
          pointerId: 1,
          pointerType: 'touch',
          ...at(hex),
          ...given,
        }),
      ),
    );
  const ready = async (state = rich(), you = ANA) => {
    const lit = vi.spyOn(World.prototype, 'flare');
    onTestFinished(() => lit.mockRestore());
    const table = await playTable(entry, played(state, you));
    await expect
      .element(table.screen.getByRole('group', { name: 'Your goods' }))
      .toBeVisible();
    await expect
      .poll(() => table.screen.getByText('Raising the island…').elements())
      .toEqual([]);
    stopTime();
    return { ...table, lit };
  };
  const ring = () => document.querySelector('[data-place="ring"]');

  it('goes up where you hold still, once at a time', async () => {
    const { signals, lit } = await ready();
    pointer('pointerdown', 4);
    pass(100);
    expect(ring()).toBeNull();
    pass(300);
    expect(ring()).not.toBeNull();
    expect(signals.send).not.toHaveBeenCalled();
    pass(50);
    expect(signals.send.mock.calls).toEqual([[{ flare: 4 }]]);
    expect(ring()).toBeNull();
    pointer('pointerup', 4);
    expect(lit.mock.calls).toEqual([[0, 4]]);
    expect(tags().map((tag) => tag.querySelector('b')?.textContent)).toEqual(['You']);
    // The next has to wait until this one is out.
    pointer('pointerdown', 5, { button: 2 });
    pointer('pointerup', 5, { button: 2 });
    expect(signals.send).toHaveBeenCalledTimes(1);
    pass(2_700);
    expect(tags()).toEqual([]);
    pointer('pointerdown', 5, { button: 2 });
    pointer('pointerup', 5, { button: 2 });
    expect(signals.send).toHaveBeenLastCalledWith({ flare: 5 });
  });

  it('does not go up for a tap, a drag, or two fingers', async () => {
    const { signals } = await ready();
    pointer('pointerdown', 4);
    pointer('pointerup', 4);
    pointer('pointerdown', 4);
    pointer('pointermove', 5);
    pass(500);
    pointer('pointerup', 5);
    pointer('pointerdown', 4);
    pointer('pointerdown', 6, { isPrimary: false, pointerId: 2 });
    pass(500);
    pointer('pointerup', 4);
    pointer('pointerdown', 4, { button: 2 });
    pointer('pointerup', 6, { button: 2 });
    expect(signals.send).not.toHaveBeenCalled();
  });

  it('never chooses a place to build', async () => {
    const { screen, signals } = await ready();
    const nearest = vi.spyOn(World.prototype, 'nearest').mockReturnValue(3 as never);
    onTestFinished(() => nearest.mockRestore());
    await button(screen, 'Bridge').click();
    await expect.poll(() => places(screen).elements().length).toBeGreaterThan(3);
    nearest.mockClear();
    pointer('pointerdown', 4);
    pass(500);
    expect(signals.send.mock.calls).toEqual([[{ flare: 4 }]]);
    pointer('pointerup', 4);
    expect(nearest).not.toHaveBeenCalled();
  });

  it('that can’t go up leaves a slow tap a tap', async () => {
    const { screen, signals } = await ready();
    const nearest = vi.spyOn(World.prototype, 'nearest').mockReturnValue(3 as never);
    onTestFinished(() => nearest.mockRestore());
    await button(screen, 'Bridge').click();
    await expect.poll(() => places(screen).elements().length).toBeGreaterThan(3);
    pointer('pointerdown', 5, { button: 2 });
    pointer('pointerup', 5, { button: 2 });
    nearest.mockClear();
    pointer('pointerdown', 4);
    pass(500);
    expect(ring()).toBeNull();
    pointer('pointerup', 4);
    expect(signals.send).toHaveBeenCalledTimes(1);
    expect(nearest).toHaveBeenCalled();
  });

  it('is sent to a garden out of sight without moving the table', async () => {
    const { screen } = await ready();
    const far = vi.spyOn(World.prototype, 'screen').mockReturnValue([3000, 3000]);
    onTestFinished(() => far.mockRestore());
    const gardens = screen
      .getByRole('group', { name: 'Send a flare' })
      .getByRole('button');
    (gardens.elements()[0] as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}');
    const main = document.querySelector('main');
    expect([main?.scrollLeft, main?.scrollTop]).toEqual([0, 0]);
  });

  it('of someone else says whose it is, for everyone', async () => {
    const { screen, signals, lit } = await ready();
    signals.come(BEN, { flare: 7 });
    signals.come(BEN, { flare: 8 });
    signals.come(CLEO, { flare: 8 });
    // Not what the server would pass on, and what comes back of your own.
    signals.come(CLEO, 'flare');
    signals.come(ANA, { flare: 1 });
    expect(lit.mock.calls).toEqual([
      [1, 7],
      // Their next takes the place of the first.
      [1, 8],
      [2, 8],
    ]);
    await expect
      .element(screen.getByText(/^Bartholomew sends a flare over /))
      .toBeInTheDocument();
    expect(tags()).toHaveLength(2);
    const flag = button(screen, /^Bartholomew: /).element();
    expect(flag.className).toMatch(/calls/);
    pass(2_700);
    expect(tags()).toEqual([]);
    expect(flag.className).not.toMatch(/calls/);
  });

  it('that could not be sent does not burn here either', async () => {
    const { signals, lit } = await ready();
    signals.send.mockReturnValue(false);
    pointer('pointerdown', 4);
    pass(500);
    expect(signals.send).toHaveBeenCalledTimes(1);
    pointer('pointerup', 4);
    expect(lit).not.toHaveBeenCalled();
    expect(tags()).toEqual([]);
  });

  it('is sent by keyboard too', async () => {
    const { screen, signals } = await ready();
    const gardens = screen
      .getByRole('group', { name: 'Send a flare' })
      .getByRole('button');
    expect(gardens.elements()).toHaveLength(19);
    (gardens.elements()[0] as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}{Enter}');
    expect(signals.send.mock.calls).toEqual([[{ flare: 1 }]]);
  });

  it('is not for those who watch', async () => {
    const { screen } = await renderTable(entry, seenBy(rich(), null));
    await expect.element(button(screen, /^Ana: 2 points/)).toBeVisible();
    expect(screen.getByRole('group', { name: 'Send a flare' }).elements()).toEqual([]);
  });
});

describe('someone who watches', () => {
  it('is asked nothing, and sees nobody’s goods', async () => {
    const { screen } = await renderTable(entry, seenBy(rich(), null));
    await expect
      .element(sign(screen).filter({ hasText: 'It’s Ana’s turn.' }))
      .toBeVisible();
    expect(screen.getByRole('group', { name: 'Your goods' }).elements()).toEqual([]);
    expect(button(screen, 'Offer a trade').elements()).toEqual([]);
    await button(screen, /^Ana: 2 points, 15 goods/).click();
    await expect.element(screen.getByText('Goods in hand')).toBeVisible();
  });
});

it('keeps the room for your goods while their pictures are on the way', async () => {
  const { screen } = await playTable(entry, played(rich()));
  const goods = screen.getByRole('group', { name: 'Your goods' });
  await expect.element(goods).toBeVisible();
  const pictures = [...goods.element().querySelectorAll('img')];
  await Promise.all(pictures.map((picture) => picture.decode()));
  const { height } = goods.element().getBoundingClientRect();
  for (const picture of pictures) picture.removeAttribute('src');
  expect(goods.element().getBoundingClientRect().height).toBeCloseTo(height, 0);
});

describe('the way in', () => {
  const flights = async (state: State) => {
    const flies = vi.spyOn(World.prototype, 'open');
    onTestFinished(() => flies.mockRestore());
    const { screen } = await playTable(entry, played(state));
    await expect.element(held(screen, 3, 'amber')).toBeVisible();
    await expect
      .poll(() => screen.getByText('Raising the island…').elements())
      .toEqual([]);
    return flies.mock.calls.length;
  };

  it('leads to an island where nobody lives yet', async () => {
    expect(await flights({ ...rich(), homes: {}, bridges: {} })).toBe(1);
  });

  it('is not shown again in the middle of a game', async () => {
    expect(await flights(rich())).toBe(0);
  });
});

describe('a table of six', () => {
  const six = (given: Partial<State> = {}) =>
    begin(6, {
      ...given,
      hands: { [ANA]: [3, 3, 3, 3, 3], [DEV]: [4, 3, 3, 3, 3] },
    });

  const says = (text: string) =>
    expect.element(page.getByRole('status').filter({ hasText: text })).toBeVisible();

  it('marks whoever builds after this turn, until they do', async () => {
    const { screen } = await playTable(entry, played(six()));
    const next = screen.getByText('next', { exact: true });
    await expect.element(next).toBeVisible();
    expect(next.element().closest('button')?.getAttribute('aria-label')).toMatch(
      /^Dev: .*, builds after this turn$/,
    );
    await says('Dev builds after you.');
    await button(screen, 'End turn').click();
    await says('Dev builds.');
    await says('No dice, and only the supply trades.');
    expect(next.elements()).toEqual([]);
    expect(button(screen, 'Offer a trade').elements()).toEqual([]);
  });

  it('rings once for the second of a pair, not again for all they build', async () => {
    const start = six({ turn: DEV, second: true });
    start.hands[DEV] = [2, 2, 2, 2, 2];
    vi.mocked(hear).mockClear();
    const { screen } = await playTable(entry, played(start, DEV));
    const bells = () => vi.mocked(hear).mock.calls.filter(([name]) => name === 'turn');
    await says('Your turn to build.');
    await expect.poll(bells).toHaveLength(1);
    await button(screen, 'Trade').click();
    await button(screen, 'Get one more silk').click();
    await expect.poll(bells).toHaveLength(1);
  });

  it('has only the supply to trade with in the second of a pair', async () => {
    const { screen } = await playTable(
      entry,
      played(six({ turn: DEV, second: true }), DEV),
    );
    await says('Your turn to build.');
    expect(button(screen, 'Roll').elements()).toEqual([]);
    await button(screen, 'Trade').click();
    await button(screen, 'Get one more silk').click();
    expect(button(screen, 'Ask everyone').elements()).toEqual([]);
    await button(screen, 'Give the supply 4 bloomwood').click();
    await button(screen, 'Trade with the supply').click();
    await expect.element(held(screen, 4, 'silk')).toBeVisible();
    await expect.element(button(screen, 'End turn')).toBeEnabled();
  });

  it('has a pale banner whose goods can be read, also when they are too many', async () => {
    const start = six({
      step: { kind: 'discard', owes: { seat_finn: 4 } },
      happened: [{ type: 'rolled', by: ANA, dice: [3, 4] }],
    });
    start.hands.seat_finn = [8, 0, 0, 0, 0];
    const { screen } = await playTable(entry, played(start));
    const banner = button(screen, /^Finn: /);
    await expect.element(banner).toBeVisible();
    const held = banner.element().querySelector('[data-place="holds"] > *');
    if (held === null) throw new Error('the goods are there');
    await expect
      .poll(() => getComputedStyle(held).backgroundColor)
      .toBe('rgb(91, 63, 208)');
    expect(getComputedStyle(held).color).toBe('rgb(255, 255, 255)');
  });
});
