import { cx, type ResultProps } from '@mh-tabletop/ui';
import { useState } from 'react';

import { isLandmark, POINTS } from '../content';
import { SIDES, sideOf } from '../content/people';
import { ending as words } from '../content/words';
import { homesOf } from '../island';
import type { SkyfolkView } from '../types';
import { Icon, type IconName } from './Icon';
import s from './result.module.css';

const COLUMNS: readonly IconName[] = [
  'cottage',
  'windmill',
  'route',
  'circle',
  'landmark',
];

/** Who won, and what everyone's points were for. */
export function Result({ view, room, you }: ResultProps<SkyfolkView>) {
  // Whoever played may leave the table while the others still look at this.
  const [names] = useState(
    () => new Map(room.seats.map((seat) => [seat.id, seat.name] as const)),
  );
  if (view.step.kind !== 'over')
    return (
      <div className={s.result}>
        <h2>{words.gone}</h2>
      </div>
    );
  const { winner } = view.step;
  const landmarks = (view.landmarks?.[winner] ?? []).filter(isLandmark);
  const ranked = [...view.players].sort(
    (a, b) =>
      Number(b === winner) - Number(a === winner) ||
      (view.points[b] ?? 0) - (view.points[a] ?? 0),
  );
  const parts = (id: string) => [
    homesOf(view, id, false).length * POINTS.cottage,
    homesOf(view, id, true).length * POINTS.windmill,
    view.route === id ? POINTS.route : 0,
    view.circle === id ? POINTS.circle : 0,
    (view.landmarks?.[id] ?? []).length * POINTS.landmark,
  ];
  return (
    <div className={s.result}>
      <h2>{winner === you ? words.you : words.wins(names.get(winner) ?? '')}</h2>
      {landmarks.length > 0 ? <p>{words.revealed(landmarks)}</p> : null}
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">{words.player}</span>
            </th>
            {COLUMNS.map((name, i) => (
              <th key={name} scope="col" title={words.columns[i]}>
                <Icon name={name} />
                <span className="sr-only">{words.columns[i]}</span>
              </th>
            ))}
            <th scope="col">
              <span className="sr-only">{words.all}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((id) => (
            <tr key={id} className={cx(id === winner && s.won)}>
              <th scope="row">
                <span className={s.who}>
                  <i style={{ background: SIDES[sideOf(view.players, id)].colour }} />
                  <span>{id === you ? 'You' : names.get(id)}</span>
                </span>
              </th>
              {parts(id).map((points, i) => (
                <td key={COLUMNS[i]}>{points}</td>
              ))}
              <td>
                <b>{view.points[id]}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
