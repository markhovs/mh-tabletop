import { cx, type ResultProps } from '@mh-tabletop/ui';
import { useState } from 'react';

import { isLandmark } from '../content';
import { SIDES, sideOf } from '../content/people';
import { ending as words } from '../content/words';
import { chartOf } from '../maps';
import type { SkyfolkView, Source } from '../types';
import { levelOf, STEPS, wonderOf } from '../wonders';
import { clothOf } from './art';
import { partsOf, winText } from './finale';
import { Icon } from './Icon';
import { Lanterns } from './Lanterns';
import s from './result.module.css';

/** All that brings points on a map, or on the island alone. */
function columnsFor({ map }: SkyfolkView['board']): Source[] {
  const plan = map === undefined ? null : chartOf(map).plan;
  return [
    'cottage',
    'windmill',
    ...(plan !== null && plan.prize > 0 ? (['shore'] as const) : []),
    ...(plan?.lost === undefined ? [] : (['lantern'] as const)),
    ...(plan?.villages === undefined ? [] : (['kite'] as const)),
    ...(plan?.routeless ? [] : (['route'] as const)),
    // Where raiders hold the homes there is neither.
    ...(plan?.raids === undefined ? (['circle', 'landmark'] as const) : []),
  ];
}

/** Who won, and what everyone's points were for. */
export function Result({ view, room, you }: ResultProps<SkyfolkView>) {
  // Whoever played may leave the table while the others still look at this.
  const [names] = useState(
    () =>
      new Map(
        // Some may have left before the result came.
        [...(room.scores.at(-1)?.players ?? []), ...room.seats].map(
          ({ id, name }) => [id, name] as const,
        ),
      ),
  );
  if (view.step.kind !== 'over')
    return (
      <div className={s.result}>
        <h2>{words.gone}</h2>
      </div>
    );
  const { winner, winners = [winner], last = false } = view.step;
  const landmarks = (view.landmarks?.[winner] ?? []).filter(isLandmark);
  const ranked = [...view.players].sort(
    (a, b) =>
      Number(winners.includes(b)) - Number(winners.includes(a)) ||
      (view.points[b] ?? 0) - (view.points[a] ?? 0),
  );
  const [wonder, level] = [wonderOf(view, winner), levelOf(view, winner)];
  const top = view.points[winner];
  // Then the kites decided.
  const kites = view.players.some(
    (id) => !winners.includes(id) && view.points[id] === top,
  );
  const columns = columnsFor(view.board);
  const parts = (id: string) => {
    const all = partsOf(view, id);
    return columns.map((column) =>
      all.reduce((sum, { source, points }) => sum + (source === column ? points : 0), 0),
    );
  };
  return (
    <div className={s.result}>
      <div className={s.head}>
        <span
          className={s.flag}
          style={clothOf(sideOf(view.players, winner))}
          aria-hidden="true"
        >
          <Lanterns lit={view.points[winner] ?? 0} goal={view.goal} />
          <b>{view.points[winner]}</b>
        </span>
        <h2>{winText(winners, you, (id) => names.get(id) ?? '')}</h2>
      </div>
      {last ? <p>{words.last(kites)}</p> : null}
      {wonder === null ? null : (
        <p>{level >= STEPS ? words.finished(wonder) : words.highest(wonder, level)}</p>
      )}
      {view.roosts === undefined ? null : <p>{words.home(winner === you)}</p>}
      {landmarks.length > 0 ? <p>{words.revealed(landmarks)}</p> : null}
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">{words.player}</span>
            </th>
            {columns.map((name) => (
              <th key={name} scope="col" title={words.columns[name]}>
                <Icon name={name} />
                <span className="sr-only">{words.columns[name]}</span>
              </th>
            ))}
            <th scope="col">
              <span className="sr-only">{words.all}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((id) => (
            <tr key={id} className={cx(winners.includes(id) && s.won)}>
              <th scope="row">
                <span className={s.who}>
                  <i style={{ background: SIDES[sideOf(view.players, id)].colour }} />
                  <span>{id === you ? 'You' : names.get(id)}</span>
                </span>
              </th>
              {parts(id).map((points, i) => (
                <td key={columns[i]}>{points}</td>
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
