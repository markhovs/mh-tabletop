import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commands, userEvent } from 'vitest/browser';
import { renderUi } from '../test/render';
import { Hand, type HandCard } from './Hand';

const cards: HandCard[] = [
  { id: 'c01', label: 'One', face: '1' },
  { id: 'c02', label: 'Two', face: '2' },
  { id: 'c03', label: 'Three', face: '3', disabled: true },
  { id: 'c04', label: 'Four', face: '4' },
];

afterEach(() => commands.reducedMotion(false));
// Each test tabs in from the top of the page, not from where the last one left focus.
beforeEach(() => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
});

/** How far up an element is moved by its transform, in px (negative is up). */
function liftOf(element: Element): number {
  return new DOMMatrixReadOnly(getComputedStyle(element).transform).f;
}

describe('Hand', () => {
  it('moves between cards with the arrow keys and plays with Enter', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} />,
    );
    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'One' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(screen.getByRole('button', { name: 'Two' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onPlay).toHaveBeenCalledWith('c02');
  });

  it('plays with Space too, and wraps around the ends', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} />,
    );
    await userEvent.tab();
    await userEvent.keyboard('{ArrowLeft}');
    await expect.element(screen.getByRole('button', { name: 'Four' })).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(onPlay).toHaveBeenCalledWith('c04');
  });

  it('never plays a disabled card', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} />,
    );
    await screen.getByRole('button', { name: 'Three' }).click({ force: true });
    await userEvent.keyboard('{Enter}');
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('plays a card that is tapped twice: once to lift it, once to play it', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} />,
    );
    const two = screen.getByRole('button', { name: 'Two' });
    await two.click();
    expect(onPlay).not.toHaveBeenCalled();
    await expect.element(two).toHaveAttribute('aria-pressed', 'true');
    await two.click();
    expect(onPlay).toHaveBeenCalledWith('c02');
  });

  it('plays nothing while disabled as a whole', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} disabled />,
    );
    const one = screen.getByRole('button', { name: 'One' });
    await one.click({ force: true });
    await one.click({ force: true });
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('lifts a chosen card towards the player', async () => {
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={() => {}} />,
    );
    const two = screen.getByRole('button', { name: 'Two' });
    await two.click();
    await expect.poll(() => liftOf(two.element())).toBeLessThan(-5);
  });

  it('marks the chosen card without moving it when motion is reduced', async () => {
    await commands.reducedMotion(true);
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={() => {}} />,
    );
    const two = screen.getByRole('button', { name: 'Two' });
    await two.click();
    await expect.element(two).toHaveAttribute('aria-pressed', 'true');
    await new Promise((r) => setTimeout(r, 300));
    expect(liftOf(two.element())).toBe(0);
  });

  it('starts keyboard focus on the first card that can be played', async () => {
    const hand = [{ ...cards[0], disabled: true } as HandCard, ...cards.slice(1)];
    const screen = await renderUi(
      <Hand label="Your hand" cards={hand} onPlay={() => {}} />,
    );
    await userEvent.tab();
    await expect.element(screen.getByRole('button', { name: 'Two' })).toHaveFocus();
  });

  it('stays reachable by Tab after the focused card is played', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} />,
    );
    await userEvent.tab();
    await userEvent.keyboard('{ArrowLeft}');
    await userEvent.keyboard('{Enter}');
    expect(onPlay).toHaveBeenCalledWith('c04');
    await screen.rerender(
      <Hand label="Your hand" cards={cards.slice(0, 3)} onPlay={() => {}} />,
    );
    await expect
      .element(screen.getByRole('button', { name: 'Four' }))
      .not.toBeInTheDocument();
    const tabbable = screen
      .getByRole('button')
      .elements()
      .filter((card) => card.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
  });

  it('brings focus back to the hand once the move is answered', async () => {
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={() => {}} />,
    );
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await screen.rerender(
      <Hand label="Your hand" cards={cards} onPlay={() => {}} disabled />,
    );
    await screen.rerender(
      <Hand label="Your hand" cards={cards.slice(1)} onPlay={() => {}} />,
    );
    await expect.element(screen.getByRole('button', { name: 'Two' })).toHaveFocus();
  });

  it('gives every card at least a 44 px target', async () => {
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={() => {}} />,
    );
    for (const card of cards) {
      const box = screen
        .getByRole('button', { name: card.label })
        .element()
        .getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });
});
