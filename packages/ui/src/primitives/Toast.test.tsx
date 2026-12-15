import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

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
    const screen = await render(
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
});
