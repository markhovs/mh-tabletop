import { createFileRoute } from '@tanstack/react-router';

import { NewTable } from '../home/NewTable';

export const Route = createFileRoute('/new/$gameId')({ component: NewTableRoute });

function NewTableRoute() {
  const { gameId } = Route.useParams();
  return <NewTable gameId={gameId} />;
}
