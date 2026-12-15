import { MotionProvider } from '@mh-tabletop/ui';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { render } from 'vitest-browser-react';

/** Renders `ui` inside a router at `path`, so links and navigation work in component tests. */
export async function renderWithRouter(ui: ReactNode, path = '/') {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <MotionProvider>{ui}</MotionProvider>,
    }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const screen = await render(<RouterProvider router={router} />);
  return { screen, router };
}
