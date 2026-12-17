import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { routeTree } from './routeTree.gen';

// React drops whatever is typed or tapped while the browser prepares a fade,
// and browsers fill in names the moment a page appears.
it.runIf(document.startViewTransition)(
  'takes input from the start, without a fade on the first page',
  async () => {
    const fade = vi.spyOn(document, 'startViewTransition');
    onTestFinished(() => fade.mockRestore());
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ['/new/sandbox'] }),
    });
    const screen = await render(<RouterProvider router={router} />);
    await expect
      .element(screen.getByRole('textbox', { name: 'Your name' }))
      .toBeVisible();
    // Long enough for a fade that shouldn't be there to start.
    await new Promise((done) => setTimeout(done, 500));
    expect(fade).not.toHaveBeenCalled();
  },
);
