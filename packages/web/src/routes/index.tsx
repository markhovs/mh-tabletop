import { createFileRoute } from '@tanstack/react-router';

import { JoinBox } from '../home/JoinBox';
import { ResumeList } from '../home/ResumeList';
import { Shelf } from '../home/Shelf';
import { Brand } from '../shell/Brand';

export const Route = createFileRoute('/')({ component: Home });

function Home() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-8 px-safe pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex flex-col gap-1">
        <h1>
          <Brand />
        </h1>
        <p className="text-ink-muted">Pick a game, send the link, play.</p>
      </header>
      <JoinBox />
      <ResumeList />
      <Shelf />
    </main>
  );
}
