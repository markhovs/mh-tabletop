import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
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
      </Sheet>
    </>
  );
}

describe('Sheet', () => {
  it('opens as a labelled dialog, closes on Escape, and returns focus to its opener', async () => {
    const screen = await renderUi(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open chat' });
    await opener.click();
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
