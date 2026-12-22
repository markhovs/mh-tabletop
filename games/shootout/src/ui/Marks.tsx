import { shouts } from '../content/signs';
import { gunOf } from './guns';
import s from './scene.module.css';
import type { Performed } from './script';

/** A burst, cut like the rest of the pictures. */
function Burst() {
  const points = Array.from({ length: 22 }, (_, i) => {
    const angle = (i * Math.PI) / 11;
    const radius = i % 2 === 0 ? 48 - ((i * 7) % 11) : 24;
    return `${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`;
  }).join(' ');
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      <polygon points={points} fill="#e2a94f" stroke="#21160f" strokeWidth="3" />
      <polygon points={points} fill="#f4e3ba" transform="scale(0.55)" />
    </svg>
  );
}

const Hole = () => (
  <svg viewBox="-50 -50 100 100" aria-hidden="true">
    <path
      d="M-5-34 4-19 21-27 19-9 37-3 21 8 27 26 8 20-3 38-10 20-29 24-20 7-36-4-18-11-22-28-9-19Z"
      fill="#f4e3ba"
      stroke="#21160f"
      strokeWidth="3"
    />
    <circle r="13" fill="#21160f" />
  </svg>
);

/** The door of the jail, as high and wide as whatever it falls in front of. */
const Bars = () => (
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path
      d="M10 0V100M30 0V100M50 0V100M70 0V100M90 0V100M0 14H100M0 86H100"
      stroke="#21160f"
      strokeWidth="9"
    />
    <path
      d="M9 0V100M29 0V100M49 0V100M69 0V100M89 0V100M0 13H100M0 85H100"
      stroke="#8d8478"
      strokeWidth="3.5"
    />
  </svg>
);

/** How many embers fly off a fuse. */
const EMBERS = 6;

const several = (count: number, name: string, className: string | undefined) =>
  Array.from({ length: count }, (_, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: they are alike, and never change
    <div key={i} data-mark={name} className={className} />
  ));

const burst = (
  <div data-mark="burst" className={s.mark}>
    <Burst />
  </div>
);

const shout = (text: string) => (
  <div data-mark="shout" className={s.shout}>
    {text}
  </div>
);

/** Everything a moment draws over the table. It can't be seen until it is played. */
export function Marks({ act }: { act: Performed }) {
  switch (act.do) {
    case 'shoot':
      return (
        <>
          {several(gunOf(act.gun).bullets, 'trail', s.trail)}
          {burst}
        </>
      );
    case 'dodge':
      return (
        <>
          {act.bare ? null : (
            <>
              {several(1, 'trail', s.trail)}
              <div data-mark="hole" className={s.mark}>
                <Hole />
              </div>
            </>
          )}
          {shout(shouts.dodged)}
        </>
      );
    case 'duel':
      return shout(shouts.duel);
    case 'bars':
      return (
        <div data-mark="bars" className={s.mark}>
          <Bars />
        </div>
      );
    case 'fuse':
      return (
        <>
          {several(EMBERS, 'ember', s.ember)}
          {burst}
        </>
      );
    case 'hit':
    case 'blast':
      return burst;
    default:
      return null;
  }
}
