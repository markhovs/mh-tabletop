import { cx } from '@mh-tabletop/ui';
import { type CSSProperties, type ReactNode, useEffect, useId, useState } from 'react';

import { actions, crew } from '../content/crew';
import { slip } from '../content/slip';
import { slipWords as words } from '../content/words';
import type { Places } from './layout';
import { CrewSymbol } from './Symbol';
import s from './slip.module.css';
import { hear } from './sound/play';

const Nothing = () => (
  <td className={s.nothing}>
    <span aria-hidden="true">–</span>
    <span className="sr-only">{words.nothing}</span>
  </td>
);

/** Everything there is to do, one press away, at any time. */
export function Slip({ x, button, panel, top }: Places['slip']) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const turn = () => {
    hear('card');
    setOpen(!open);
  };
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, [open]);
  return (
    <>
      <button
        type="button"
        data-place="slip"
        aria-expanded={open}
        aria-controls={id}
        className={s.button}
        style={{ left: x, bottom: button }}
        onClick={turn}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 9.5h18M9 9.5V20" />
        </svg>
        {words.open}
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape and its button close it too */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a tap on it only puts it away */}
      <div
        id={id}
        inert={!open}
        className={cx(s.slip, open && s.open)}
        style={{ left: x, bottom: panel, maxHeight: `calc(100% - ${panel + top}px)` }}
        onClick={turn}
      >
        <SlipTables />
      </div>
    </>
  );
}

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <tr>
    <th scope="row">{name}</th>
    <td>{children}</td>
  </tr>
);

const SlipTables = () => (
  <>
    <table className={s.always}>
      <caption>{words.always}</caption>
      <tbody>
        {slip.always.map(({ act, text }) => (
          <Row key={act} name={actions[act].name}>
            {text}
          </Row>
        ))}
      </tbody>
    </table>
    <table>
      <thead>
        <tr>
          <th scope="col">{words.character}</th>
          <th scope="col">{words.does}</th>
          <th scope="col">{words.stops}</th>
        </tr>
      </thead>
      <tbody>
        {slip.crew.map(({ who, does, stops }) => (
          <tr key={who} style={{ '--c': crew[who].colour } as CSSProperties}>
            <th scope="row">
              <CrewSymbol who={who} />
              {crew[who].name}
            </th>
            {does === null ? (
              <Nothing />
            ) : (
              <td>
                <b>{actions[does.act].name}</b> {does.text}
              </td>
            )}
            {stops === null ? <Nothing /> : <td>{stops}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  </>
);
