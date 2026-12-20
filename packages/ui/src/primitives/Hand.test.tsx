import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commands, type Locator, userEvent } from 'vitest/browser';
import { clearTable, frame, renderUi, settled } from '../test/render';
import { Hand, type HandCard } from './Hand';

const cards: HandCard[] = [
  { id: 'c01', label: 'One', face: '1' },
  { id: 'c02', label: 'Two', face: '2' },
  { id: 'c03', label: 'Three', face: '3', disabled: true },
  { id: 'c04', label: 'Four', face: '4' },
];

afterEach(() => commands.reducedMotion(false));
// Each test tabs in from the top of the page, not from where the last one left focus.
beforeEach(async () => {
  await clearTable();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
});

/** How far a card is from its place in the hand, in px (negative is up), lifted or dragged. */
function liftOf(card: Element): number {
  let y = 0;
  for (
    let at: Element | null = card;
    at && at.tagName !== 'FIELDSET';
    at = at.parentElement
  )
    y += new DOMMatrixReadOnly(getComputedStyle(at).transform).f;
  return Math.round(y * 10) / 10;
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
    await settled();
    await screen.getByRole('button', { name: 'Three' }).click({ force: true });
    await userEvent.keyboard('{Enter}');
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('plays a card that is tapped twice: once to lift it, once to play it', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} />,
    );
    await settled();
    const two = screen.getByRole('button', { name: 'Two' });
    await two.click();
    expect(onPlay).not.toHaveBeenCalled();
    await expect.element(two).toHaveAttribute('aria-pressed', 'true');
    await two.click();
    expect(onPlay).toHaveBeenCalledWith('c02');
  });

  /** Once a card has stopped, `lift` px from its place: a slide is measured on the card. */
  const atRest = async (card: Locator, lift: number) => {
    let before = Number.NaN;
    await expect
      .poll(async () => {
        await frame();
        const now = liftOf(card.element());
        const still = now === before;
        before = now;
        return still ? now : null;
      })
      .toBe(lift);
  };
  /**
   * Presses a card, moves `by` px up, and lets go. Measured on the hand: the
   * card itself pops up on the way, and would make the slide longer.
   */
  const slide = async (card: Locator, by: number) => {
    const hand = card.element().closest('fieldset');
    if (hand === null) throw new Error('the card is in no hand');
    const [from, box] = [hand, card.element()].map((el) => el.getBoundingClientRect());
    const x = (box?.left ?? 0) - (from?.left ?? 0) + 25;
    const y = (box?.top ?? 0) - (from?.top ?? 0) + 60;
    await userEvent.dragAndDrop(hand, hand, {
      sourcePosition: { x, y },
      targetPosition: { x, y: y - by },
      steps: 3,
      force: true,
    });
  };

  it('takes a tap as a tap when the finger slips a little', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} />,
    );
    await settled();
    const two = screen.getByRole('button', { name: 'Two' });
    await slide(two, 6);
    await expect.element(two).toHaveAttribute('aria-pressed', 'true');
    expect(onPlay).not.toHaveBeenCalled();
    await atRest(two, -16);
    await slide(two, 6);
    await expect.poll(() => onPlay.mock.calls).toEqual([['c02']]);
  });

  it('takes a card that is pulled a little way and let go as neither tapped nor played', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} />,
    );
    await settled();
    const two = screen.getByRole('button', { name: 'Two' });
    await slide(two, 30);
    // Back in its place, popped up a little under the mouse.
    await atRest(two, -10);
    await expect.element(two).toHaveAttribute('aria-pressed', 'false');
    await two.click();
    await expect.element(two).toHaveAttribute('aria-pressed', 'true');
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('takes a click without a press, as a screen reader makes one, also after a drag', async () => {
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={() => {}} />,
    );
    await settled();
    const two = screen.getByRole('button', { name: 'Two' });
    await slide(two, 30);
    // Back in its place, popped up a little under the mouse.
    await atRest(two, -10);
    (two.element() as HTMLElement).click();
    await expect.element(two).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps a lifted card up after a flick, however quick', async () => {
    const onDrop = vi.fn();
    const screen = await renderUi(
      <Hand
        label="Your hand"
        cards={cards}
        onPlay={() => {}}
        lifted="c02"
        onLift={() => {}}
        onDrop={onDrop}
      />,
    );
    await settled();
    const two = screen.getByRole('button', { name: 'Two' });
    await atRest(two, -16);
    const { left, top } = two.element().getBoundingClientRect();
    const send = (type: string, by: number) =>
      two.element().dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          isPrimary: true,
          pointerId: 1,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: left + 25,
          clientY: top + 60 - by,
        }),
      );
    // All within one frame.
    send('pointerdown', 0);
    send('pointermove', 20);
    send('pointermove', 40);
    send('pointerup', 40);
    await frame();
    await atRest(two, -16);
  });

  it('plays nothing while disabled as a whole', async () => {
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={onPlay} disabled />,
    );
    await settled();
    const one = screen.getByRole('button', { name: 'One' });
    await one.click({ force: true });
    await one.click({ force: true });
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('lifts a chosen card towards the player', async () => {
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={() => {}} />,
    );
    await settled();
    const two = screen.getByRole('button', { name: 'Two' });
    await two.click();
    await expect.element(two).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => liftOf(two.element())).toBeLessThan(-5);
  });

  it('marks the chosen card without moving it when motion is reduced', async () => {
    await commands.reducedMotion(true);
    const screen = await renderUi(
      <Hand label="Your hand" cards={cards} onPlay={() => {}} />,
    );
    await settled();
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

  describe('in the width there is', () => {
    const many = (count: number): HandCard[] =>
      Array.from({ length: count }, (_, i) => ({
        id: `m${i}`,
        label: `Card ${i + 1}`,
        face: String(i + 1),
      }));
    const held = async (count: number, width: number) => {
      const screen = await renderUi(
        <div style={{ width, display: 'flex', justifyContent: 'center' }}>
          <Hand label="Your hand" cards={many(count)} onPlay={() => {}} />
        </div>,
      );
      await settled();
      const hand = screen.getByRole('group', { name: 'Your hand' }).element();
      const boxes = screen
        .getByRole('button')
        .elements()
        .map((card) => card.getBoundingClientRect());
      const between = boxes
        .slice(1)
        .map((box, i) => box.left + box.width / 2 - (boxes[i]?.left ?? 0))
        .map((x, i) => x - (boxes[i]?.width ?? 0) / 2);
      return { screen, hand, boxes, between };
    };

    it.each([
      [1, 300],
      [5, 300],
      [7, 300],
      [5, 900],
      [15, 900],
    ])(
      'holds %i cards in %i px, each with enough showing to tap',
      async (count, width) => {
        const { hand, boxes, between } = await held(count, width);
        const space = hand.parentElement?.getBoundingClientRect();
        expect(Math.min(...boxes.map((b) => b.left))).toBeGreaterThanOrEqual(
          (space?.left ?? 0) - 1,
        );
        expect(Math.max(...boxes.map((b) => b.right))).toBeLessThanOrEqual(
          (space?.right ?? 0) + 1,
        );
        for (const gap of between) expect(gap).toBeGreaterThanOrEqual(31);
        expect(hand.scrollWidth).toBe(hand.clientWidth);
      },
    );

    it('keeps the cards apart as before where there is room', async () => {
      const { between } = await held(5, 900);
      for (const gap of between) expect(gap).toBeGreaterThan(44);
    });

    it('scrolls sideways once even that is too much, and shows the card in focus', async () => {
      const { screen, hand, between } = await held(15, 300);
      for (const gap of between) expect(gap).toBeGreaterThanOrEqual(31);
      expect(hand.scrollWidth).toBeGreaterThan(hand.clientWidth);
      const last = screen.getByRole('button', { name: 'Card 15' });
      await userEvent.tab();
      await userEvent.keyboard('{ArrowLeft}');
      await expect.element(last).toHaveFocus();
      await expect
        .poll(() => last.element().getBoundingClientRect().right)
        .toBeLessThanOrEqual(hand.getBoundingClientRect().right + 1);
    });
  });

  describe('when the game decides what is lifted', () => {
    it('tells the game about a tap, and plays the lifted card on the next one', async () => {
      const onPlay = vi.fn();
      const onLift = vi.fn();
      const hand = (lifted: string | null) => (
        <Hand
          label="Your hand"
          cards={cards}
          onPlay={onPlay}
          lifted={lifted}
          onLift={onLift}
        />
      );
      const screen = await renderUi(hand(null));
      await settled();
      const two = screen.getByRole('button', { name: 'Two' });
      await two.click();
      expect(onLift).toHaveBeenCalledWith('c02');
      await expect.element(two).toHaveAttribute('aria-pressed', 'false');
      await screen.rerender(hand('c02'));
      await expect.element(two).toHaveAttribute('aria-pressed', 'true');
      await two.click();
      expect(onPlay).toHaveBeenCalledWith('c02');
      // Still up: a card may wait for its target.
      await expect.element(two).toHaveAttribute('aria-pressed', 'true');
    });

    it('lets a card be lifted to look at, even one that can’t be played', async () => {
      const onPlay = vi.fn();
      const onLift = vi.fn();
      const hand = (lifted: string | null) => (
        <Hand
          label="Your hand"
          cards={cards}
          onPlay={onPlay}
          lifted={lifted}
          onLift={onLift}
        />
      );
      const screen = await renderUi(hand(null));
      await settled();
      const three = screen.getByRole('button', { name: 'Three' });
      await expect.element(three).toHaveAttribute('aria-disabled', 'true');
      await three.click({ force: true });
      expect(onLift).toHaveBeenCalledWith('c03');
      await screen.rerender(hand('c03'));
      await three.click({ force: true });
      await userEvent.keyboard('{Enter}');
      expect(onPlay).not.toHaveBeenCalled();
      await userEvent.keyboard('{ArrowLeft}');
      await userEvent.keyboard('{ArrowRight}');
      await expect.element(three).toHaveFocus();
    });

    it('lets go of a card that can’t be played when it is chosen again', async () => {
      const onLift = vi.fn();
      const hand = (lifted: string | null) => (
        <Hand
          label="Your hand"
          cards={cards}
          onPlay={() => {}}
          lifted={lifted}
          onLift={onLift}
        />
      );
      const screen = await renderUi(hand(null));
      await settled();
      const three = screen.getByRole('button', { name: 'Three' });
      (three.element() as HTMLElement).focus();
      await userEvent.keyboard('{Enter}');
      expect(onLift).toHaveBeenLastCalledWith('c03');
      await screen.rerender(hand('c03'));
      await userEvent.keyboard('{Enter}');
      expect(onLift).toHaveBeenLastCalledWith(null);
      await three.click({ force: true });
      expect(onLift).toHaveBeenCalledTimes(3);
      expect(onLift).toHaveBeenLastCalledWith(null);
    });

    it('holds up several cards at once, any of which plays on one tap', async () => {
      const onPlay = vi.fn();
      const screen = await renderUi(
        <Hand
          label="Your hand"
          cards={cards}
          onPlay={onPlay}
          lifted={['c01', 'c02']}
          onLift={() => {}}
        />,
      );
      await settled();
      for (const [name, up] of [
        ['One', 'true'],
        ['Two', 'true'],
        ['Three', 'false'],
      ] as const) {
        await expect
          .element(screen.getByRole('button', { name }))
          .toHaveAttribute('aria-pressed', up);
      }
      await screen.getByRole('button', { name: 'Two' }).click();
      expect(onPlay).toHaveBeenCalledWith('c02');
    });

    it('lifts a card that is dragged, and says where it is dropped', async () => {
      const onLift = vi.fn();
      const onDrop = vi.fn();
      const onPlay = vi.fn();
      const screen = await renderUi(
        <div style={{ paddingTop: 300, width: 400 }}>
          <div data-testid="target" style={{ width: 80, height: 80 }} />
          <Hand
            label="Your hand"
            cards={cards}
            onPlay={onPlay}
            lifted={null}
            onLift={onLift}
            onDrop={onDrop}
          />
        </div>,
      );
      await settled();
      const target = screen.getByTestId('target');
      await userEvent.dragAndDrop(screen.getByRole('button', { name: 'Two' }), target, {
        steps: 10,
      });
      // Motion reports a drag on the frame after it.
      await expect.poll(() => onDrop.mock.calls.length).toBe(1);
      expect(onLift).toHaveBeenCalledWith('c02');
      const [id, at] = onDrop.mock.calls[0] ?? [];
      const box = target.element().getBoundingClientRect();
      expect(id).toBe('c02');
      expect(at.x).toBeGreaterThan(box.left);
      expect(at.x).toBeLessThan(box.right);
      expect(at.y).toBeGreaterThan(box.top);
      expect(at.y).toBeLessThan(box.bottom);
      expect(onPlay).not.toHaveBeenCalled();
    });
  });

  it('drops a lifted card where it is let go, and doesn’t play it too', async () => {
    const onDrop = vi.fn();
    const onPlay = vi.fn();
    const screen = await renderUi(
      <Hand
        label="Your hand"
        cards={cards}
        onPlay={onPlay}
        lifted="c02"
        onLift={() => {}}
        onDrop={onDrop}
      />,
    );
    await settled();
    const two = screen.getByRole('button', { name: 'Two' });
    await slide(two, 30);
    await expect.poll(() => onDrop.mock.calls.length).toBe(1);
    expect(onPlay).not.toHaveBeenCalled();
    // A slip is a tap, so nothing was dropped anywhere.
    await atRest(two, -16);
    await slide(two, 6);
    await expect.poll(() => onPlay.mock.calls).toEqual([['c02']]);
    await frame();
    await frame();
    expect(onDrop).toHaveBeenCalledTimes(1);
  });

  describe('under the mouse', () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({
      id: `h${i}`,
      label: `Card ${i}`,
      face: String(i),
    }));
    /** Moves the mouse onto the part of card `i` that shows, 40 px below its top. */
    const pointAt = (i: number) => {
      const card = document.querySelector(`[aria-label="Card ${i}"]`);
      const place = card?.closest('fieldset > span')?.getBoundingClientRect();
      if (!place) throw new Error(`no card ${i}`);
      return userEvent.hover(document.querySelector('fieldset') ?? document.body, {
        position: {
          x:
            place.left +
            8 -
            (document.querySelector('fieldset')?.getBoundingClientRect().left ?? 0),
          y: 40,
        },
      });
    };
    /** The card that shows 40 px to the right of where card `i` begins: its neighbour covers it there. */
    const coverOf = (i: number) => {
      const card = document.querySelector(`[aria-label="Card ${i}"]`);
      const place = card?.closest('fieldset > span')?.getBoundingClientRect();
      if (!place) throw new Error(`no card ${i}`);
      return document
        .elementFromPoint(place.left + 44, place.top + 50)
        ?.closest('button')
        ?.getAttribute('aria-label');
    };

    for (const disabled of [false, true]) {
      it(`pops up each card in turn, over the next${disabled ? ', also when it isn’t your turn' : ''}`, async () => {
        const screen = await renderUi(
          <div style={{ width: 390 }}>
            <Hand label="Your hand" cards={ten} onPlay={() => {}} disabled={disabled} />
          </div>,
        );
        await settled();
        expect(coverOf(4)).not.toBe('Card 4');
        for (const i of [4, 5, 6, 3]) {
          await pointAt(i);
          const card = screen.getByRole('button', { name: `Card ${i}` }).element();
          await expect
            .poll(() => liftOf(card), { message: `card ${i}` })
            .toBeLessThan(-5);
          if (!disabled) expect(coverOf(i)).toBe(`Card ${i}`);
        }
        await expect
          .poll(() => liftOf(screen.getByRole('button', { name: 'Card 4' }).element()))
          .toBe(0);
        await userEvent.unhover(screen.getByRole('group', { name: 'Your hand' }));
        await expect
          .poll(() => liftOf(screen.getByRole('button', { name: 'Card 3' }).element()))
          .toBe(0);
      });
    }

    it('only brings the card to the front when motion is reduced', async () => {
      await commands.reducedMotion(true);
      const screen = await renderUi(
        <div style={{ width: 390 }}>
          <Hand label="Your hand" cards={ten} onPlay={() => {}} />
        </div>,
      );
      await settled();
      await pointAt(4);
      await expect.poll(() => coverOf(4)).toBe('Card 4');
      expect(liftOf(screen.getByRole('button', { name: 'Card 4' }).element())).toBe(0);
    });
  });

  it('takes a tap wherever a card shows, however the next one is turned', async () => {
    const many = Array.from({ length: 7 }, (_, i) => ({
      id: `w${i}`,
      label: `Wide ${i}`,
      face: String(i),
    }));
    const screen = await renderUi(
      <div style={{ width: 360 }}>
        <Hand label="Your hand" cards={many} onPlay={() => {}} />
      </div>,
    );
    await settled();
    const hand = screen.getByRole('group').element();
    const { left, right, top, bottom } = hand.getBoundingClientRect();
    const dead: string[] = [];
    for (let x = left + 2; x < right; x += 4) {
      for (let y = top + 2; y < bottom; y += 4) {
        const [first, ...under] = document.elementsFromPoint(x, y);
        // Nothing unseen lies over a card.
        const seen = first === hand || first?.closest('button') != null;
        const card = under.some((el) => el.closest('button') !== null);
        if (!seen && card) dead.push(`${Math.round(x)}, ${Math.round(y)}`);
      }
    }
    expect(dead).toEqual([]);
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
