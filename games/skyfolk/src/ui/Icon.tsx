/** Small signs on the banners and in the panels. */
const SIGNS = {
  goods: <rect x="6" y="3" width="12" height="18" rx="2.5" />,
  landmark: (
    <path d="M12 3l2.6 6.2 6.7.5-5.1 4.3 1.6 6.5L12 17l-5.8 3.5 1.6-6.5-5.1-4.3 6.7-.5z" />
  ),
  route: (
    <path
      d="M4 18c2-9 14-3 16-12"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
    />
  ),
  circle: (
    <path
      d="M7 15a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.5 1.2A3.5 3.5 0 0 1 17 15zM9 17l-1.5 4M13 17l-1.5 4M17 17l-1.5 4"
      stroke="currentColor"
      strokeWidth="1.5"
    />
  ),
  cottage: <path d="M12 3l9 8h-2.5v9h-13v-9H3z" />,
  shore: (
    <path d="M7 3h1.6v1.2l9.4 3-9.4 3V15H7zM3 16.5c2 0 2-1 4.5-1s2.5 1 4.5 1 2-1 4.5-1 2.5 1 4.5 1c-.8 3-4 5.5-9 5.5s-8.2-2.5-9-5.5z" />
  ),
  lantern: (
    <path
      d="M12 1.5v3M12 19.5v3M8.5 5h7c3.5 5.5 3.5 8.5 0 14h-7C5 13.5 5 10.5 8.5 5z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  ),
  kite: (
    <path
      d="M12 1.5l7.5 6.5L12 17.5 4.5 8zM12 17.5c3.5 1.5 0 2.5 1.5 4.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  ),
  /** A stormship. */
  bolt: <path d="M14 1L4 14h7l-2 9 11-14h-7z" />,
  wonder: <path d="M2 21V9l10-7 10 7v12h-6v-6a4 4 0 00-8 0v6z" />,
  windmill: <path d="M12 10l-7-6 1-1 7 6 6-7 1 1-6 7 7 6-1 1-6-5 2 10H8l2-9-6 5-1-1z" />,
} as const;

export type IconName = keyof typeof SIGNS;

export const Icon = ({ name, className }: { name: IconName; className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
    {SIGNS[name]}
  </svg>
);
