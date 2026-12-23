import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { AnimatePresence, type MotionStyle } from 'motion/react';
import * as m from 'motion/react-m';
import { type RefObject, useEffect, useRef, useState } from 'react';

import { holograms, portraits } from '../art';
import { crew } from '../content/crew';
import { doing, type Names, says } from '../content/words';
import { PACE } from '../pace';
import type { Character } from '../types';
import { cx } from './cx';
import s from './hologram.module.css';
import type { Places } from './layout';
import type { Claim, Step } from './staging';
import { useScript } from './use-script';

/** Those who claim the same thing for the same reason stand behind one hologram. */
interface Group {
  key: string;
  who: Character;
  by: string[];
  does: Claim['does'];
}

function grouped(claims: readonly Claim[]): Group[] {
  const groups: Group[] = [];
  for (const { by, who, does } of claims) {
    const same = groups.find((g) => does === null && g.does === null && g.who === who);
    if (same !== undefined) same.by.push(by);
    else groups.push({ key: does === null ? `stop-${who}` : 'do', who, by: [by], does });
  }
  return groups;
}

/** What someone is found out to be, once the light went over them. */
type Found = 'solid' | 'torn' | null;

/** Everyone who claims to be someone, as holograms over the table. */
export function Holograms({
  claims,
  step,
  places: { holo, shape },
  names,
  you,
}: {
  claims: readonly Claim[];
  step: Step | null;
  places: Places;
  names: Names;
  you: string | null;
}) {
  const groups = grouped(claims);
  const proof = step?.what.type === 'proof' ? step.what : null;
  const slim = shape !== 'large';
  return (
    <AnimatePresence>
      {groups.map(({ key, who, by, does }, i) => {
        const checked = proof !== null && proof.who === who && by.includes(proof.of);
        // Who stops it comes to the front, and what is stopped steps aside.
        const aside = i < groups.length - 1;
        const shift =
          groups.length < 2 ? 0 : aside ? (slim ? -0.26 : -0.52) : slim ? 0.2 : 0.34;
        return (
          <m.div
            key={key}
            exit={{ opacity: 0, scaleY: 0.06 }}
            transition={{ duration: 0.3 }}
            data-hologram={who}
            className={cx(s.place, aside && s.aside, slim && s.slim)}
            style={
              {
                '--c': crew[who].colour,
                '--hw': `${holo.width}px`,
                left: holo.x + shift * holo.width,
                top: holo.y,
                '--size': aside ? (slim ? 0.62 : 0.72) : 1,
                transformOrigin: '50% 100%',
              } as MotionStyle
            }
          >
            <Hologram
              who={who}
              aside={aside}
              title={
                does === null
                  ? says.blocks(
                      by.filter((id) => id !== you).map(names.whom),
                      by.includes(you ?? ''),
                    )
                  : doing(names, { ...does, by: by[0] ?? '' })
              }
              proof={checked && proof !== null ? proof.shown : null}
            />
          </m.div>
        );
      })}
    </AnimatePresence>
  );
}

function Hologram({
  who,
  title,
  aside,
  proof,
}: {
  who: Character;
  title: string;
  aside: boolean;
  /** How a challenge ends that is settled now; `null` without one. */
  proof: boolean | null;
}) {
  const [found, setFound] = useState<Found>(null);
  // Whoever else stands behind it is a hologram again.
  if (proof === null && found !== null) setFound(null);
  const picture = useRef<HTMLImageElement>(null);
  return (
    <div className={cx(s.holo, found === 'solid' && s.solid, found === 'torn' && s.torn)}>
      <i className={s.ray} data-ambient />
      <img
        ref={picture}
        src={holograms[who]}
        alt=""
        draggable={false}
        className={s.picture}
        data-ambient
      />
      <i className={s.lines} data-ambient />
      <img src={portraits[who]} alt="" draggable={false} className={s.real} />
      {proof === null ? null : (
        <Scan picture={picture} onFound={() => setFound(proof ? 'solid' : 'torn')} />
      )}
      {found === 'torn' ? <Tear picture={picture.current} who={who} /> : null}
      <p data-place={aside ? undefined : 'claim'} className={s.plate}>
        <span>{title}</span>
        <b>{crew[who].name}</b>
      </p>
    </div>
  );
}

/** The light that goes over a hologram, to see whether it is true. */
function Scan({
  picture,
  onFound,
}: {
  picture: RefObject<HTMLImageElement | null>;
  onFound(): void;
}) {
  const bar = useRef<HTMLElement>(null);
  useScript(({ at, move }) => {
    move(
      bar.current,
      [
        { top: '100%', opacity: 1 },
        { top: '-4%', opacity: 1 },
        { top: '70%', opacity: 1 },
        { top: '20%', opacity: 1 },
      ],
      { duration: PACE.scan - 30 },
    );
    move(picture.current, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.7)' }], {
      duration: PACE.scan - 80,
    });
    at(PACE.scan, onFound);
  });
  return <i ref={bar} className={s.bar} />;
}

/** How high one torn strip is, in px. */
const STRIP = 5;

/** A bluff: the hologram breaks up into strips and noise. */
function Tear({ picture, who }: { picture: HTMLImageElement | null; who: Character }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = useReducedMotionSafe();
  useEffect(() => {
    const pen = canvas.current?.getContext('2d');
    if (calm || pen == null || picture === null || picture.naturalWidth === 0) return;
    const { width, height } = pen.canvas;
    const strip = (STRIP / height) * picture.naturalHeight;
    const start = performance.now();
    let next = 0;
    const draw = (now: number) => {
      const part = Math.min(1, Math.max(0, now - start) / (PACE.tear - 150));
      const gone = part * part;
      pen.clearRect(0, 0, width, height);
      for (let y = 0; y < height; y += STRIP) {
        if (Math.random() < gone * 0.85) continue;
        const far = Math.random() < 0.3 + part ? 1 : 0.1;
        const x = (Math.random() - 0.5) * width * (0.08 + gone * 1.1) * far;
        pen.globalAlpha = (1 - gone) * (0.6 + Math.random() * 0.4);
        pen.drawImage(
          picture,
          0,
          (y / height) * picture.naturalHeight,
          picture.naturalWidth,
          strip,
          x,
          y,
          width,
          STRIP,
        );
      }
      pen.globalAlpha = 1;
      for (let i = 0; i < 190 * (1 - part); i++) {
        pen.fillStyle = Math.random() < 0.5 ? '#fff' : crew[who].colour;
        pen.fillRect(
          Math.random() * width,
          height * (0.08 + Math.random() * 0.9),
          2 + Math.random() * 16,
          1.6,
        );
      }
      if (part < 1) next = requestAnimationFrame(draw);
    };
    next = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(next);
  }, [calm, picture, who]);
  return <canvas ref={canvas} width={300} height={400} className={s.noise} />;
}
