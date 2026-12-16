import { isRoomCode } from '@mh-tabletop/platform';
import { ToastProvider } from '@mh-tabletop/ui';
import { createFileRoute, useLocation } from '@tanstack/react-router';

import { NotFound } from '../shell/NotFound';
import { TablePage } from '../table/TablePage';

export const Route = createFileRoute('/play')({ component: Play });

function Play() {
  const code = useLocation({ select: (location) => location.hash.toUpperCase() });
  if (!isRoomCode(code)) return <NotFound />;
  // A new code is a new table: start its connection from scratch.
  return (
    <ToastProvider>
      <TablePage key={code} code={code} />
    </ToastProvider>
  );
}
