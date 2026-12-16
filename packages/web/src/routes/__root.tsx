import { createRootRoute, Outlet } from '@tanstack/react-router';
import { ViewTransition } from 'react';

import { AppProviders } from '../shell/AppProviders';
import { NotFound } from '../shell/NotFound';

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: NotFound,
});

function Root() {
  return (
    <AppProviders>
      <div className="felt min-h-dvh text-ink">
        <ViewTransition>
          <Outlet />
        </ViewTransition>
      </div>
    </AppProviders>
  );
}
