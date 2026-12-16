import { ToastProvider } from '@mh-tabletop/ui';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { render } from 'vitest-browser-react';
import { AppProviders } from '../shell/AppProviders';

/** Renders `ui` inside a router at `path`, so links and navigation work in component tests. */
export async function renderWithRouter(ui: ReactNode, path = '/') {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <AppProviders>
          <ToastProvider>{ui}</ToastProvider>
        </AppProviders>
      ),
    }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const screen = await render(<RouterProvider router={router} />);
  return { screen, router };
}
