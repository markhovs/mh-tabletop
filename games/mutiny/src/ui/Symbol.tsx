import type { ReactNode } from 'react';

import type { Character } from '../types';

/** What each character is known by, on a grid of 24. */
const SYMBOLS: Readonly<Record<Character, ReactNode>> = {
  quartermaster: (
    <>
      <path
        d="M12 1.8 20.8 6.9v10.2L12 22.2 3.2 17.1V6.9Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M7.6 8h8.8v2.1H7.6zM7.6 11.2h8.8v2.1H7.6zM7.6 14.4h8.8v2.1H7.6z" />
    </>
  ),
  saboteur: (
    <>
      <path
        d="M9.4 2.4A10 10 0 0 0 9.4 21.6M14.6 2.4a10 10 0 0 1 0 19.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <path d="m13.8 4.6-6 8.6h3.6l-1.2 6.2 6-8.8h-3.7z" />
    </>
  ),
  smuggler: (
    <>
      <path d="M3 15.4c1.6 4.2 5 6.2 9 6.2s7.4-2 9-6.2l-3-.9c-1 2.7-3 4-6 4s-5-1.3-6-4z" />
      <path
        d="M12 2v7.4M7.8 8.2 12 13.6l4.2-5.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      />
    </>
  ),
  envoy: (
    <>
      <circle
        cx="8.4"
        cy="12"
        r="6.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
      />
      <circle
        cx="15.6"
        cy="12"
        r="6.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
      />
      <path d="M12 9.2 13.8 12 12 14.8 10.2 12z" />
    </>
  ),
  engineer: (
    <path
      d="M12 1.6 21 6.8v10.4l-9 5.2-9-5.2V6.8Zm0 5.6a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6Z"
      fillRule="evenodd"
    />
  ),
};

export const CrewSymbol = ({ who }: { who: Character }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    {SYMBOLS[who]}
  </svg>
);
