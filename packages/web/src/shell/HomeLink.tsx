import { Link } from '@tanstack/react-router';

/** The way back to the home page from any dead end. */
export function HomeLink() {
  return (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-semibold text-[#2a1a05] shadow-lg focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
    >
      Back to OwlGames
    </Link>
  );
}
