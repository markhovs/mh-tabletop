import type { TableProps } from '@mh-tabletop/ui';
import { useEffect } from 'react';

import { buttons, capital, person as words } from '../content/words';
import { longestRoute, piecesLeft } from '../island';
import { edgeOf } from '../land';
import { landOf } from '../maps';
import type { SkyfolkIntent, SkyfolkView } from '../types';
import { Button } from './Button';
import { Dot, Panel, Row } from './Panel';
import { usePlaying } from './Playing';
import { namesAt } from './Prompt';
import s from './person.module.css';
import { pointsSeen } from './staging';

/** How long someone's route is shown, in ms. */
const LOOK = 3_500;

/** Everything all can see of a player. */
export function PersonPanel(
  props: TableProps<SkyfolkView, SkyfolkIntent> & { id: string },
) {
  const { view, id, you, stage, insets } = props;
  const { now, change } = usePlaying(view);
  const name = capital(namesAt(props)(id));
  const holds = now.holds[id] ?? { goods: 0, cards: 0 };
  const route = longestRoute(now, id).length;
  const harbours = now.board.harbours.filter(({ edge }) =>
    edgeOf(landOf(now.board), edge).ends.some((corner) => now.homes[corner]?.by === id),
  );
  const rows = [
    [words.goods, holds.goods],
    [words.cards, holds.cards],
    [words.callers, words.circle(now.callers[id] ?? 0, now.circle === id)],
    [words.route, words.longest(route, now.route === id)],
    [
      words.harbours,
      [...new Set(harbours.map(({ good }) => words.harbour(good)))].join(', ') ||
        words.none,
    ],
    [
      words.left,
      words.pieces(
        piecesLeft(now, id, 'bridge'),
        now.board.map === undefined ? null : piecesLeft(now, id, 'airship'),
        piecesLeft(now, id, 'cottage'),
        piecesLeft(now, id, 'windmill'),
      ),
    ],
  ] as const;
  return (
    <Panel
      title={
        <>
          <Dot players={view.players} id={id} />
          {words.title(name, pointsSeen(now, id, you))}
        </>
      }
      onClose={() => change({ panel: null })}
      stage={stage}
      insets={insets}
    >
      <dl className={s.facts}>
        {rows.map(([what, value]) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {route === 0 ? null : (
        <Row>
          <Button onClick={() => change({ route: id, panel: null })}>
            {buttons.route}
          </Button>
        </Row>
      )}
    </Panel>
  );
}

/** Someone's route is shown for a while, then the day goes on. */
export function useRouteLook(view: SkyfolkView) {
  const { plan, change } = usePlaying(view);
  const { route } = plan;
  useEffect(() => {
    if (route === null) return;
    const timer = setTimeout(() => change({ route: null }), LOOK);
    return () => clearTimeout(timer);
  }, [route, change]);
}
