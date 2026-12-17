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
    const toast = document.querySelector<HTMLElement>('[popover]');
    if (toast === null) throw new Error('toasts are on the page');
    await expect.element(toast).toMatchTextContent('It is not your turn.');
    expect(toast.matches(':popover-open')).toBe(true);
    expect(shown).toEqual(['closed', 'open']);
  });

  it('is read out inside an open sheet, where the rest of the page is silent', async () => {
    const screen = await renderUi(
      <ToastProvider>
        <Sheet open onClose={() => {}} title="Chat" side="bottom">
          <Trigger />
        </Sheet>
      </ToastProvider>,
    );
    // There before the message, or a screen reader would not notice it arrive.
    const heard = screen.getByRole('dialog').getByRole('status');
    await expect.element(heard).toBeInTheDocument();
    await expect.element(heard).toHaveTextContent('');
    await screen.getByRole('button', { name: 'Try' }).click();
    await expect.element(heard).toHaveTextContent('It is not your turn.');
  });
});
