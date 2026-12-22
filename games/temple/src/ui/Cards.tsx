import type { StageSize } from '@mh-tabletop/ui';
import { type CSSProperties, useEffect, useId, useRef, useState } from 'react';

import { portraitOf } from '../art';
import { roles, words } from '../content/words';
import type { Chamber, Counts, Role } from '../types';
import s from './cards.module.css';
import { cx } from './cx';
import { Door } from './Door';
import { DOOR_RATIO } from './layout';
import { Press } from './Press';
import { hear } from './sound/play';
import { useScript } from './use-script';

/** Brings the keyboard to a card, unless someone is busy elsewhere, such as writing in the chat. */
function useFocus(again: boolean) {
  const card = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: its button left, and took the focus with it
  useEffect(() => {
    if ((document.activeElement ?? document.body) === document.body)
      card.current?.focus();
  }, [again]);
  return card;
}

const isShort = ({ height }: StageSize) => height < 480;

/** Who you are, at the start of a game. */
export function RoleCard({
  role,
  face,
  stage,
  onSeen,
}: {
  role: Role;
  face: number;
  stage: StageSize;
  onSeen(): void;
}) {
  const title = useId();
  const card = useFocus(false);
  const portrait = useRef<HTMLImageElement>(null);
  useScript(({ move }) => {
    hear('role');
    move(
      portrait.current,
      [
        { transform: 'perspective(900px) rotateY(180deg)', filter: 'brightness(0.1)' },
        { transform: 'none', filter: 'none' },
      ],
      { duration: 900, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' },
    );
  });
  const width = Math.min(
    250,
    stage.width * 0.5,
    stage.height * (isShort(stage) ? 0.5 : 0.29),
  );
  return (
    <div className={s.over}>
      <section
        ref={card}
        tabIndex={-1}
        aria-labelledby={title}
        className={cx(s.card, isShort(stage) && s.beside)}
      >
        <img
          ref={portrait}
          src={portraitOf(role, face)}
          alt=""
          draggable={false}
          className={cx(s.portrait, s[role])}
          style={{ width }}
        />
        <div className={s.told}>
          <h2 id={title} className={s.title}>
            {roles[role].you}
          </h2>
          <p>{roles[role].goal}</p>
          <Press onClick={onSeen}>{words.gotIt}</Press>
        </div>
      </section>
    </div>
  );
}

const ORDER: readonly Chamber[] = ['gold', 'fire', 'empty'];
/** Between two doors that are looked at, in px. */
const BETWEEN = 7;
/** How long the slabs take to go down, and one round of mixing, in ms. */
const CLOSE = 1000;
const MIX = 230;
const MIXES = 3;

function shuffled(count: number): number[] {
  const places = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [places[i], places[j]] = [places[j] ?? 0, places[i] ?? 0];
  }
  return places;
}

/** What you have this round, sorted, until you say you know it. Then it closes and is mixed. */
export function LookCard({
  holds,
  stage,
  closing,
  disabled,
  onReady,
  onShut,
}: {
  holds: Counts;
  stage: StageSize;
  closing: boolean;
  disabled: boolean;
  onReady(): void;
  onShut(): void;
}) {
  const title = useId();
  const card = useFocus(closing);
  // As it was when you began to look: someone may open one while yours still close.
  const [found] = useState(() =>
    ORDER.flatMap((what) => Array.from({ length: holds[what] }, () => what)),
  );
  const width = Math.floor(
    Math.min(
      130,
      (stage.width - 36) / found.length - BETWEEN,
      (stage.height - (isShort(stage) ? 190 : 260)) / DOOR_RATIO,
    ),
  );
  return (
    <div className={s.over}>
      <section ref={card} tabIndex={-1} aria-labelledby={title} className={s.card}>
        <h2 id={title} className={s.title}>
          {words.yourChambers}
        </h2>
        <p>{words.lookNow}</p>
        <ul
          aria-label={words.yourChambers}
          className={s.doors}
          style={{ '--dw': `${width}px`, gap: BETWEEN } as CSSProperties}
        >
          {found.map((what, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: they never change
            <li key={i} data-own>
              <Door found={what} closing={closing} />
            </li>
          ))}
        </ul>
        {closing ? (
          <Shutting step={width + BETWEEN} onShut={onShut} />
        ) : (
          <Press disabled={disabled} onClick={onReady}>
            {words.ready}
          </Press>
        )}
      </section>
    </div>
  );
}

/** Mixes the doors once they are closed. It takes the button's place. */
function Shutting({ step, onShut }: { step: number; onShut(): void }) {
  useScript(({ at, move, calm }) => {
    hear('ready');
    if (calm) {
      at(CLOSE / 2, onShut);
      return;
    }
    const doors = [...document.querySelectorAll('[data-own]')];
    for (let round = 0; round < MIXES; round++) {
      at(CLOSE + round * MIX, () => {
        hear('deal', MIX * 0.8);
        for (const [i, to] of shuffled(doors.length).entries()) {
          move(
            doors[i],
            [{ transform: 'none' }, { transform: `translateX(${(to - i) * step}px)` }],
            { duration: MIX - 20, easing: 'ease-in-out' },
          );
        }
      });
    }
    at(CLOSE + MIXES * MIX, onShut);
  });
  return <span className={s.shutting} />;
}
