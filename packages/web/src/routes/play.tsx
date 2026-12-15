import { isRoomCode } from '@mh-tabletop/platform';
import { createFileRoute, useLocation } from '@tanstack/react-router';

import { NotFound } from '../shell/NotFound';
import { TablePage } from '../table/TablePage';

export const Route = createFileRoute('/play')({ component: Play });

function Play() {
  const code = useLocation({ select: (location) => location.hash.toUpperCase() });
  if (!isRoomCode(code)) return <NotFound />;
  // A new code is a new table: start its connection from scratch.
  return <TablePage key={code} code={code} />;
}
