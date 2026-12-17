import { Link } from '@tanstack/react-router';

/** The way back to the home page from any dead end. */
export function HomeLink({
  quiet = false,
}: {
  /** Something else on the page matters more. */
  quiet?: boolean;
}) {
  return (
    <Link
      to="/"
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-5 font-semibold focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none ${quiet ? 'text-ink-muted' : 'bg-accent text-[#2a1a05] shadow-lg'}`}
    >
      Back to OwlGames
    </Link>
  );
}
