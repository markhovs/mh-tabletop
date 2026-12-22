import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { useRef, useState } from 'react';

import { roleArt } from '../art';
import { goalOf, roles } from '../content/roles';
import { words } from '../content/table';
import { posterOf } from './places';
import s from './scene.module.css';
import type { Act } from './script';
import { useOnce } from './use-once';

/** Long enough to read it, in ms. */
const ROLE_TIME = 3000;

/** Your role, shown to you alone as the game begins. Then it goes to your poster. */
export function RoleCard({
  act: { who, role, three },
  at,
}: {
  act: Extract<Act, { do: 'role' }>;
  at: number;
}) {
  const calm = useReducedMotionSafe();
  const card = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  useOnce(
    () => {
      const box = card.current?.getBoundingClientRect();
      const poster = posterOf(who)?.getBoundingClientRect();
      if (card.current === null || box === undefined || poster === undefined) return null;
      const x = poster.x + poster.width / 2 - (box.x + box.width / 2);
      const y = poster.y + poster.height / 2 - (box.y + box.height / 2);
      const held = { transform: 'perspective(900px) rotateY(0deg)', opacity: 1 };
      const moving = [
        { transform: 'perspective(900px) rotateY(-90deg)', opacity: 1 },
        { ...held, offset: 0.12 },
        { ...held, offset: 0.88, easing: 'ease-in' },
        {
          transform: `translate(${x}px, ${y}px) scale(${poster.width / box.width})`,
          opacity: 0,
        },
      ];
      return card.current.animate(calm ? [{ ...held }, { ...held }] : moving, {
        duration: ROLE_TIME,
        delay: at,
        easing: 'ease-out',
      });
    },
    () => setOver(true),
  );
  if (over) return null;
  return (
    <div className={s.middle}>
      <div ref={card} className={s.role}>
        <p>{words.youAre}</p>
        <img src={roleArt[role]} alt="" />
        <b>{roles[role].name}</b>
        <p>{goalOf(role, three)}</p>
      </div>
    </div>
  );
}
