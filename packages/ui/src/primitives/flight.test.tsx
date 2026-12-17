import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { commands } from 'vitest/browser';
import { cleanup } from 'vitest-browser-react';

import { renderUi } from '../test/render';
import { Hand } from './Hand';
import { Pile } from './Pile';
import { PlayedCard } from './PlayedCard';

afterEach(() => commands.reducedMotion(false));

const frame = () => new Promise((done) => requestAnimationFrame(done));

// Clear the last test's table and let a frame pass, or its cards would fly into this one's.
beforeEach(async () => {
  await cleanup();
  await frame();
});
const cards = (ids: readonly string[]) =>
  ids.map((id) => ({ id, label: `Card ${id}`, face: id }));

function centre(element: Element) {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** A pile at the top of a 400 × 500 table and a hand at the bottom. */
function Table({ hand, played }: { hand: readonly string[]; played: string | null }) {
  return (
    <div style={{ position: 'relative', width: 400, height: 500 }}>
      <div style={{ position: 'absolute', top: 20, left: 150 }}>
        <Pile label="Pile">
          {played === null ? null : (
            <PlayedCard
              key={played}
              id={played}
              label={`Played ${played}`}
              face={played}
            />
          )}
        </Pile>
      </div>
      <div style={{ position: 'absolute', bottom: 0, left: 100 }}>
        <Hand label="Your hand" cards={cards(hand)} onPlay={() => {}} />
      </div>
    </div>
  );
}

/**
 * Follows something frame by frame from now on, and says how near it came to a
 * spot. Looking only once after a render would miss the start on a slow machine.
 */
function follow(where: () => { x: number; y: number } | null) {
  const path: Array<{ x: number; y: number }> = [];
  const look = () => {
    const spot = where();
    if (spot !== null) path.push(spot);
  };
  const step = () => {
    // Once everything that starts in this frame is in place.
    setTimeout(look);
    next = requestAnimationFrame(step);
  };
  let next = requestAnimationFrame(step);
  onTestFinished(() => cancelAnimationFrame(next));
  return (spot: { x: number; y: number }) =>
    Math.min(...path.map((at) => Math.hypot(at.x - spot.x, at.y - spot.y)));
}

/** Wait for this before the landing: until its first frame, a card sits where it will land. */
const takeOff = { timeout: 5000 };

/** Waits until the hand has been dealt and nothing moves. */
async function settled() {
  await frame();
  await frame();
  await expect.poll(() => document.getAnimations().length, { timeout: 3000 }).toBe(0);
}

describe('a played card', () => {
  it('flies from the hand to the pile', async () => {
    const screen = await renderUi(<Table hand={['a', 'b']} played={null} />);
    const card = screen.getByRole('button', { name: 'Card a' });
    await expect.element(card).toBeVisible();
    await settled();
    const start = centre(card.element());

    const played = screen.getByRole('img', { name: 'Played a' });
    const nearest = follow(() => {
      const element = played.query();
      return element === null ? null : centre(element);
    });
    await screen.rerender(<Table hand={['b']} played="a" />);
    const pile = { x: 150 + 22, y: 20 + 32 };
    const root = screen.container.firstElementChild?.getBoundingClientRect();
    if (root === undefined) throw new Error('the table is on the page');
    const rest = { x: root.left + pile.x, y: root.top + pile.y };
    const halfway = distance(start, rest) / 2;
    await expect.poll(() => nearest(start), takeOff).toBeLessThan(halfway);
    await expect.poll(() => distance(centre(played.element()), rest)).toBeLessThan(1);
  });

  it('is in the pile at once with reduced motion', async () => {
    await commands.reducedMotion(true);
    const screen = await renderUi(<Table hand={['a', 'b']} played={null} />);
    await expect.element(screen.getByRole('button', { name: 'Card a' })).toBeVisible();
    await screen.rerender(<Table hand={['b']} played="a" />);
    const played = screen.getByRole('img', { name: 'Played a' }).element();
    await frame();
    const early = centre(played);
    await new Promise((done) => setTimeout(done, 300));
    expect(distance(early, centre(played))).toBeLessThan(1);
  });

  it('arrives from where it was played when it was never in this hand', async () => {
    const nearest = follow(() => {
      const card = document.querySelector('[aria-label="Played z"]');
      return card === null ? null : centre(card);
    });
    const screen = await renderUi(
      <PlayedCard id="z" label="Played z" face="z" from={{ x: -200, y: -80 }} />,
    );
    const played = screen.getByRole('img', { name: 'Played z' }).element();
    await expect
      .poll(() => new DOMMatrixReadOnly(getComputedStyle(played).transform).isIdentity)
      .toBe(true);
    const rest = centre(played);
    expect(nearest({ x: rest.x - 200, y: rest.y - 80 })).toBeLessThan(100);
  });

  it('can be shown a second time, close up, without losing the first', async () => {
    const screen = await renderUi(
      <>
        <Hand label="Your hand" cards={cards(['q'])} onPlay={() => {}} />
        <PlayedCard id="q" label="Close-up of q" face="q" flies={false} />
      </>,
    );
    await settled();
    const held = screen.getByRole('button', { name: 'Card q' }).element();
    expect(getComputedStyle(held).opacity).toBe('1');
    await expect
      .element(screen.getByRole('img', { name: 'Close-up of q' }))
      .toBeVisible();
  });

  it('forgets where a card was once it has been gone, such as after a reshuffle', async () => {
    const at = (left: number, card: boolean) => (
      <div style={{ width: 400, paddingLeft: left }}>
        {card ? <PlayedCard id="r" label="Played r" face="r" /> : <p>shuffling</p>}
      </div>
    );
    const screen = await renderUi(at(0, true));
    await expect.element(screen.getByRole('img', { name: 'Played r' })).toBeVisible();
    await screen.rerender(at(0, false));
    await new Promise((done) => setTimeout(done, 300));
    await screen.rerender(at(250, true));
    const played = screen.getByRole('img', { name: 'Played r' }).element();
    await frame();
    const early = centre(played);
    await new Promise((done) => setTimeout(done, 400));
    expect(distance(early, centre(played))).toBeLessThan(1);
  });

  it('never moves a card it was not told came from somewhere', async () => {
    const screen = await renderUi(<PlayedCard id="y" label="Played y" face="y" />);
    const played = screen.getByRole('img', { name: 'Played y' }).element();
    await frame();
    const early = centre(played);
    await new Promise((done) => setTimeout(done, 200));
    expect(distance(early, centre(played))).toBeLessThan(1);
  });
});

describe('the fan', () => {
  it('keeps its shape after a card is played and another is drawn', async () => {
    const ids = [...'abcdefghijklm'];
    const hand = (held: string[]) => (
      <div style={{ width: 900, paddingTop: 100 }}>
        <Hand label="Your hand" cards={cards(held)} onPlay={() => {}} />
      </div>
    );
    const centres = (container: Element) =>
      [...container.querySelectorAll('button')].map((card) => centre(card));
    const screen = await renderUi(hand(ids));
    await settled();
    const fresh = centres(screen.container);
    // An arc: the middle card highest, the ends lowest and level.
    expect((fresh[0]?.y ?? 0) - (fresh[6]?.y ?? 0)).toBeGreaterThan(8);
    await screen.rerender(hand([...ids.filter((id) => id !== 'd'), 'n']));
    await settled();
    await expect
      .poll(() =>
        Math.max(
          ...centres(screen.container).map((at, i) =>
            distance(at, fresh[i] ?? { x: 0, y: 0 }),
          ),
        ),
      )
      .toBeLessThan(1);
  });

  it('stops moving when reduced motion is turned on during a game', async () => {
    const screen = await renderUi(<Table hand={['a', 'b', 'c']} played={null} />);
    await expect.element(screen.getByRole('button', { name: 'Card c' })).toBeVisible();
    await settled();
    await commands.reducedMotion(true);
    await frame();
    await screen.rerender(<Table hand={['b', 'c']} played="a" />);
    await frame();
    const held = screen.getByRole('button', { name: 'Card c' }).element();
    const early = centre(held);
    await new Promise((done) => setTimeout(done, 300));
    expect(distance(early, centre(held))).toBeLessThan(1);
  });
});

describe('dealing', () => {
  const deals = (container: Element) =>
    [...container.querySelectorAll('button')].map((button) => {
      const [animation] = button.parentElement?.getAnimations() ?? [];
      return animation?.effect?.getComputedTiming().delay ?? null;
    });

  it('deals cards in one after another, from the point the game names', async () => {
    const from = { x: 20, y: 30 };
    const screen = await renderUi(
      <div style={{ paddingTop: 300, width: 400 }}>
        <Hand
          label="Your hand"
          cards={cards(['a', 'b', 'c'])}
          onPlay={() => {}}
          dealFrom={() => from}
        />
      </div>,
    );
    await frame();
    const delays = deals(screen.container);
    expect(delays).toEqual([0, 50, 100]);
    // Before it sets off, a card waits at the deck. Held there, however slow the test runs.
    const last = screen.getByRole('button', { name: 'Card c' }).element();
    const [deal] = last.parentElement?.getAnimations() ?? [];
    if (deal === undefined) throw new Error('the last card is being dealt');
    deal.pause();
    deal.currentTime = 0;
    expect(distance(centre(last), from)).toBeLessThan(1);
    deal.play();
    await settled();
    expect(distance(centre(last), from)).toBeGreaterThan(200);
  });

  it('deals only the card that is new', async () => {
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards(['a', 'b'])} onPlay={() => {}} />,
    );
    await settled();
    await screen.rerender(
      <Hand label="Your hand" cards={cards(['a', 'b', 'c'])} onPlay={() => {}} />,
    );
    await frame();
    expect(deals(screen.container)).toEqual([null, null, 0]);
  });

  it('dims a card dealt while nothing can be played, like the rest of the hand', async () => {
    const hand = (ids: string[], disabled: boolean) => (
      <Hand label="Your hand" cards={cards(ids)} onPlay={() => {}} disabled={disabled} />
    );
    const screen = await renderUi(hand(['a', 'b'], false));
    await settled();
    await screen.rerender(hand(['b', 'c'], true));
    await settled();
    const dimmed = (name: string) =>
      getComputedStyle(screen.getByRole('button', { name }).element()).filter;
    expect(dimmed('Card b')).toContain('brightness');
    await expect.poll(() => dimmed('Card c')).toBe(dimmed('Card b'));
  });

  it('puts cards straight in the hand with reduced motion', async () => {
    await commands.reducedMotion(true);
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards(['a', 'b'])} onPlay={() => {}} />,
    );
    await frame();
    expect(deals(screen.container)).toEqual([null, null]);
  });
});
