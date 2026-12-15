import { Link } from '@tanstack/react-router';

/** Any address the app doesn't know. */
export function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="flex flex-col items-center gap-4">
        <h1 className="font-display text-3xl font-extrabold">Nothing here</h1>
        <p className="text-ink/75">
          This table doesn't exist, or the link is incomplete.
        </p>
        <Link
          to="/"
          className="min-h-11 rounded-xl bg-accent px-5 py-2.5 font-semibold text-[#2a1a05] shadow-lg"
        >
          Back to OwlGames
        </Link>
      </div>
    </main>
  );
}
