import { MotionProvider } from '@mh-tabletop/ui';
import { createRootRoute, Outlet } from '@tanstack/react-router';
import { ViewTransition } from 'react';

import { NotFound } from '../shell/NotFound';

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: NotFound,
});

function Root() {
  return (
    <MotionProvider>
      <div className="felt min-h-dvh text-ink">
        <ViewTransition>
          <Outlet />
        </ViewTransition>
      </div>
    </MotionProvider>
  );
}
