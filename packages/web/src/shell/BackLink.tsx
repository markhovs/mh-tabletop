import { Link } from '@tanstack/react-router';

/** Back to the home page, at the top of a page that leads away from it. */
export function BackLink() {
  return (
    <Link
      to="/"
      className="-ml-2 inline-flex min-h-11 items-center gap-1 self-start rounded-xl pr-3 pl-1 font-display text-lg font-extrabold text-ink-muted hover:text-ink focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-5"
      >
        <path d="m15 5-7 7 7 7" />
      </svg>
      OwlGames
    </Link>
  );
}
