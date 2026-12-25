import type { StageInsets } from '@mh-tabletop/ui';
import { useEffect, useRef, useState } from 'react';
import { TO_WIN } from '../content';
import { type NameOf, things } from '../content/words';
import { NEAR } from './finale';
import s from './near.module.css';
import { hearPoint } from './sound/play';

/** How long it is said, in ms. */
const SAID = 3_200;

/** Says so when someone comes close to the points that win the game. */
export function Near({
  points,
  you,
  nameOf,
  insets,
}: {
  /** Everyone's, as you see them: only your own hidden ones are among them. */
  points: Record<string, number>;
  you: string | null;
  nameOf: NameOf;
  insets: StageInsets;
}) {
  const before = useRef(points);
  const [said, setSaid] = useState<{ id: string; points: number } | null>(null);
  useEffect(() => {
    const was = before.current;
    before.current = points;
    const near = Object.entries(points).find(
      ([id, now]) => now >= NEAR && now < TO_WIN && now > (was[id] ?? 0),
    );
    if (near === undefined) return;
    hearPoint(near[1]);
    setSaid({ id: near[0], points: near[1] });
  }, [points]);
  useEffect(() => {
    if (said === null) return;
    const timer = setTimeout(() => setSaid(null), SAID);
    return () => clearTimeout(timer);
  }, [said]);
  return (
    <div aria-live="polite" className={s.near} style={{ top: insets.top + 6 }}>
      {said === null ? null : (
        <p key={`${said.id} ${said.points}`}>
          {things.near(said.id === you ? null : nameOf(said.id), said.points)}
        </p>
      )}
    </div>
  );
}
