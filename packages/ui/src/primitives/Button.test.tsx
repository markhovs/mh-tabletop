import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { Button } from './Button';

describe('Button', () => {
  it('ignores clicks and says it is busy while pending', async () => {
    const onClick = vi.fn();
    const screen = await render(
      <Button pending onClick={onClick}>
        Pass
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Pass' });
    await expect.element(button).toHaveAttribute('aria-busy', 'true');
    await button.click({ force: true });
    expect(onClick).not.toHaveBeenCalled();
  });

  it('is at least 44 px in both directions, in both variants', async () => {
    const screen = await render(
      <>
        <Button>Go</Button>
        <Button variant="quiet">x</Button>
      </>,
    );
    for (const name of ['Go', 'x']) {
      const box = screen.getByRole('button', { name }).element().getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });
});
