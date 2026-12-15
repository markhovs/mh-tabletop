import { createFileRoute } from '@tanstack/react-router';

import { Brand } from '../shell/Brand';

export const Route = createFileRoute('/')({ component: Home });

function Home() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-2 px-4 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <h1>
        <Brand />
      </h1>
      <p className="text-ink/75">Pick a game, send the link, play.</p>
    </main>
  );
}
