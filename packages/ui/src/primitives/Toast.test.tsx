import { describe, expect, it, onTestFinished } from 'vitest';
import { renderUi } from '../test/render';
import { Sheet } from './Sheet';
import { ToastProvider, useToasts } from './Toast';

function Trigger() {
  const { show } = useToasts();
  return (
    <button type="button" onClick={() => show('It is not your turn.')}>
      Try
    </button>
  );
}

describe('Toast', () => {
  it('announces a message politely and lets it go', async () => {
    const screen = await renderUi(
      <ToastProvider duration={200}>
        <Trigger />
      </ToastProvider>,
    );
    await screen.getByRole('button', { name: 'Try' }).click();
    const region = screen.getByRole('status');
    await expect.element(region).toHaveTextContent('It is not your turn.');
    await expect
      .element(screen.getByText('It is not your turn.'))
      .not.toBeInTheDocument();
  });

  it('works in a browser without popovers', async () => {
    const { showPopover, hidePopover } = HTMLElement.prototype;
    Object.assign(HTMLElement.prototype, {
      showPopover: undefined,
      hidePopover: undefined,
    });
    onTestFinished(
      () => void Object.assign(HTMLElement.prototype, { showPopover, hidePopover }),
    );
    const screen = await renderUi(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await screen.getByRole('button', { name: 'Try' }).click();
    await expect.element(screen.getByText('It is not your turn.')).toBeInTheDocument();
  });

  it('shows above a sheet that was open before it', async () => {
    const screen = await renderUi(
      <ToastProvider>
        <Sheet open onClose={() => {}} title="Chat" side="bottom">
          <Trigger />
        </Sheet>
      </ToastProvider>,
    );
    await expect.element(screen.getByRole('dialog')).toBeVisible();
    // The browser stacks what it shows over the page in the order it was shown.
    const shown: string[] = [];
    document.addEventListener(
      'beforetoggle',
      (event) => shown.push((event as ToggleEvent).newState),
      { capture: true },
    );
    await screen.getByRole('button', { name: 'Try' }).click();
    const toast = screen.getByText('It is not your turn.');
    await expect.element(toast).toBeVisible();
    expect(toast.element().closest('[popover]')?.matches(':popover-open')).toBe(true);
    expect(shown).toEqual(['closed', 'open']);
  });
});
