import { StrictMode, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { type Locator, userEvent } from 'vitest/browser';
import { renderUi } from '../test/render';
import { Sheet } from './Sheet';

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open chat
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Chat" side="bottom">
        <input aria-label="Message" />
        <button type="button" onClick={() => setOpen(false)}>
          Stay
        </button>
      </Sheet>
    </>
  );
}

/** Safari doesn't give a clicked button focus, so there is only focus to return to keyboard users. */
async function openByKeyboard(opener: Locator) {
  (opener.element() as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
}

describe('Sheet', () => {
  it('opens as a labelled dialog, closes on Escape, and returns focus to its opener', async () => {
    const screen = await renderUi(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open chat' });
    await openByKeyboard(opener);
    const dialog = screen.getByRole('dialog', { name: 'Chat' });
    await expect.element(dialog).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Message' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(opener).toHaveFocus();
  });

  it('closes from its close button', async () => {
    const screen = await renderUi(<Harness />);
    await screen.getByRole('button', { name: 'Open chat' }).click();
    await screen.getByRole('button', { name: 'Close' }).click();
    await expect
      .element(screen.getByRole('dialog', { name: 'Chat' }))
      .not.toBeInTheDocument();
  });

  it('closes when the dimmed page behind it is tapped, not when its content is', async () => {
    const screen = await renderUi(<Harness />);
    await screen.getByRole('button', { name: 'Open chat' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Chat' });
    await screen.getByRole('heading', { name: 'Chat' }).click();
    await expect.element(dialog).toBeVisible();
    await userEvent.click(document.documentElement, { position: { x: 20, y: 20 } });
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it('stays open when a drag that began inside it ends outside, as when selecting text', async () => {
    const screen = await renderUi(<Harness />);
    await screen.getByRole('button', { name: 'Open chat' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Chat' });
    const inside = screen.getByRole('textbox', { name: 'Message' }).element();
    inside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    // The browser sends the click to what both ends have in common: the dialog.
    dialog.element().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await expect.element(dialog).toBeVisible();
  });

  it('returns focus to its opener when something inside it closes it', async () => {
    const screen = await renderUi(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open chat' });
    await openByKeyboard(opener);
    await screen.getByRole('button', { name: 'Stay' }).click();
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(opener).toHaveFocus();
  });

  it('is covered by its content to the last pixel, so no tap inside it counts as beside it', async () => {
    const screen = await renderUi(<Harness />);
    await screen.getByRole('button', { name: 'Open chat' }).click();
    const dialog = screen.getByRole('dialog').element();
    const { paddingTop, paddingBottom } = getComputedStyle(dialog);
    expect([paddingTop, paddingBottom]).toEqual(['0px', '0px']);
    // The room for a phone's home bar is inside the content.
    expect(dialog.className).not.toContain('safe-area');
  });

  it('opens and stays open in strict mode', async () => {
    const screen = await renderUi(
      <StrictMode>
        <Harness />
      </StrictMode>,
    );
    await screen.getByRole('button', { name: 'Open chat' }).click();
    await new Promise((done) => setTimeout(done, 100));
    await expect.element(screen.getByRole('dialog', { name: 'Chat' })).toBeVisible();
  });

  it('keeps the keyboard inside when its content is swapped', async () => {
    const sheet = (title: string, content: string) => (
      <Sheet open onClose={() => {}} title={title} side="right">
        <button type="button">{content}</button>
      </Sheet>
    );
    const screen = await renderUi(sheet('Menu', 'How to play'));
    (
      screen.getByRole('button', { name: 'How to play' }).element() as HTMLElement
    ).focus();
    await screen.rerender(
      <Sheet open onClose={() => {}} title="How to play" side="right">
        <p>Play a card.</p>
      </Sheet>,
    );
    const dialog = screen.getByRole('dialog', { name: 'How to play' }).element();
    await expect.poll(() => dialog.contains(document.activeElement)).toBe(true);
  });
});

describe('a sheet opened from a click-through layer', () => {
  it('still takes clicks and typing', async () => {
    const screen = await renderUi(
      <div style={{ pointerEvents: 'none' }}>
        <Sheet open onClose={() => {}} title="Menu" side="right">
          <input aria-label="Message" />
        </Sheet>
      </div>,
    );
    await screen.getByRole('textbox', { name: 'Message' }).click();
    await userEvent.keyboard('hi');
    await expect
      .element(screen.getByRole('textbox', { name: 'Message' }))
      .toHaveValue('hi');
  });
});
