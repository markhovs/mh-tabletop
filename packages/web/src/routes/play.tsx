import { createFileRoute, useLocation } from '@tanstack/react-router';

export const Route = createFileRoute('/play')({ component: Play });

function Play() {
  const code = useLocation({ select: (location) => location.hash });
  return (
    <main className="grid min-h-dvh place-items-center">
      <h1 className="font-display text-2xl font-extrabold tracking-[0.2em]">{code}</h1>
    </main>
  );
}
