import { afterEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import { renderUi } from '../test/render';
import { Hand } from './Hand';
import { Pile } from './Pile';
import { PlayedCard } from './PlayedCard';

afterEach(() => commands.reducedMotion(false));

const frame = () => new Promise((done) => requestAnimationFrame(done));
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

/** Waits until the hand has been dealt and nothing moves. */
async function settled() {
  await frame();
  await frame();
  await expect.poll(() => document.getAnimations().length).toBe(0);
}

describe('a played card', () => {
  it('flies from the hand to the pile', async () => {
    const screen = await renderUi(<Table hand={['a', 'b']} played={null} />);
    const card = screen.getByRole('button', { name: 'Card a' });
    await expect.element(card).toBeVisible();
    await settled();
    const start = centre(card.element());

    await screen.rerender(<Table hand={['b']} played="a" />);
    const played = screen.getByRole('img', { name: 'Played a' });
    await frame();
    const early = centre(played.element());
    const pile = { x: 150 + 22, y: 20 + 32 };
    const root = screen.container.firstElementChild?.getBoundingClientRect();
    if (root === undefined) throw new Error('the table is on the page');
    const rest = { x: root.left + pile.x, y: root.top + pile.y };
    expect(distance(early, start)).toBeLessThan(distance(early, rest));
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
    const screen = await renderUi(
      <PlayedCard id="z" label="Played z" face="z" from={{ x: -200, y: -80 }} />,
    );
    const played = screen.getByRole('img', { name: 'Played z' }).element();
    await frame();
    const early = centre(played);
    await expect
      .poll(() => new DOMMatrixReadOnly(getComputedStyle(played).transform).isIdentity)
      .toBe(true);
    const rest = centre(played);
    expect(rest.x - early.x).toBeGreaterThan(100);
    expect(rest.y - early.y).toBeGreaterThan(40);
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
    // The last card has not set off yet: it waits, unseen, at the deck.
    const last = screen.getByRole('button', { name: 'Card c' }).element();
    expect(distance(centre(last), from)).toBeLessThan(20);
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
