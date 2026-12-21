import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

import { Avatar } from './Avatar';
import { Button } from './Button';
import { Card } from './Card';
import { Hand } from './Hand';
import { MotionProvider } from './MotionProvider';
import { ToastProvider } from './Toast';

describe('MotionProvider', () => {
  it('runs every primitive on the slim, lazily loaded motion components', async () => {
    const screen = await render(
      <MotionProvider>
        <ToastProvider>
          <Button>Go</Button>
          <Card label="Seven" face="7" />
          <Hand
            label="Hand"
            cards={[{ id: 'a', label: 'A', face: 'A' }]}
            onPlay={() => {}}
          />
          <Avatar owl={{ colour: 0, tufts: 0, eyes: 0, extra: 0 }} name="Ana" />
        </ToastProvider>
      </MotionProvider>,
    );
    await expect.element(screen.getByRole('button', { name: 'Go' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Seven' })).toBeVisible();
  });
});
