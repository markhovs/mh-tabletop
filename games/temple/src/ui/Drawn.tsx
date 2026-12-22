/** The small things that are drawn right here. */
import s from './drawn.module.css';

const OUTER = 'M21 0C23 14 36 22 33 38 31 50 9 50 7 38 5 26 18 20 21 0Z';

const Tongues = () => (
  <>
    <path d={OUTER} fill="#e2501c" />
    <path
      d="M21 16C22 25 30 29 28 39 26 48 14 48 12 39 11 31 20 28 21 16Z"
      fill="#ff9a2a"
    />
    <path
      d="M20 30C21 34 25 36 24 41 23 46 17 46 16 41 15 37 19 36 20 30Z"
      fill="#ffe9a0"
    />
  </>
);

export const Torch = ({ lit }: { lit: boolean }) => (
  <svg viewBox="0 0 40 92" aria-hidden="true" className={s.torch} data-ambient>
    <path d="M11 50h18l-4 38h-10z" fill="#4a3a28" />
    <path d="M8 46h24l-3 9H11z" fill="#8d8c73" />
    <g className={lit ? s.flame : `${s.flame} ${s.out}`}>
      <Tongues />
    </g>
  </svg>
);

/** A place on the altar for a coin with an owl on it. */
export const Coin = ({ found }: { found: boolean }) => (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    {found ? (
      <>
        <circle cx="20" cy="20" r="18" fill="#b97a1e" />
        <circle cx="20" cy="19" r="16.5" fill="#f0bd45" />
        <path d="M9 9l8 5h6l8-5v14a11 10 0 0 1-22 0z" fill="#ffe08a" />
        <circle cx="15" cy="19" r="4.2" fill="#2f9c86" />
        <circle cx="25" cy="19" r="4.2" fill="#2f9c86" />
        <path d="M18 23h4l-2 5z" fill="#b97a1e" />
      </>
    ) : (
      <>
        <circle cx="20" cy="21" r="17" fill="#8f9680" />
        <circle cx="20" cy="20" r="16" fill="#141a18" />
        <circle cx="20" cy="22" r="13" fill="#1f2825" />
      </>
    )}
  </svg>
);

/** A place on the altar for a flame. */
export const Flame = ({ found }: { found: boolean }) => (
  <svg viewBox="3 -2 34 52" aria-hidden="true">
    {found ? (
      <Tongues />
    ) : (
      <path d={OUTER} fill="#141a18" stroke="#8f9680" strokeWidth="2" />
    )}
  </svg>
);
