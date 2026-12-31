import type { TableProps } from '@mh-tabletop/ui';
import { useEffect } from 'react';
import { KITES, POINTS } from '../content';
import { buttons, capital, person as words } from '../content/words';
import { longestRoute, piecesLeft } from '../island';
import { edgeOf } from '../land';
import { allStormshipsOf } from '../lines';
import { chartOf, landOf } from '../maps';
import type { SkyfolkIntent, SkyfolkView } from '../types';
import { levelOf, wonderOf } from '../wonders';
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
  const { map } = now.board;
  const routeless = map !== undefined && chartOf(map).plan.routeless === true;
  const [kites, lanterns] = [now.kites?.[id] ?? 0, now.lanterns?.[id] ?? 0];
  const kept = now.kept?.[id] ?? [];
  const roost = now.roosts?.[id];
  const wonder = wonderOf(now, id);
  const harbours = now.board.harbours.filter(({ edge }) =>
    edgeOf(landOf(now.board), edge).ends.some((corner) => now.homes[corner]?.by === id),
  );
  const rows = [
    ...(now.kites === undefined
      ? []
      : [[words.kites, words.worth(kites, Math.floor(kites / KITES.point))] as const]),
    ...(now.lanterns === undefined
      ? []
      : [[words.lanterns, words.worth(lanterns, lanterns * POINTS.lantern)] as const]),
    [words.goods, holds.goods],
    [words.cards, holds.cards],
    ...(roost === undefined
      ? [[words.callers, words.circle(now.callers[id] ?? 0, now.circle === id)] as const]
      : [
          [words.stormships, allStormshipsOf(now, id).length] as const,
          [id === you ? words.yourHome : words.home, words.lairs(roost.lairs)] as const,
        ]),
    ...(now.wonders === undefined
      ? []
      : [
          [
            words.wonder,
            wonder === null ? words.none : words.built(wonder, levelOf(now, id)),
          ] as const,
        ]),
    ...(routeless
      ? []
      : [[words.route, words.longest(route, now.route === id)] as const]),
    [
      words.harbours,
      [...new Set(harbours.map(({ good }) => words.harbour(good)))].join(', ') ||
        words.none,
    ],
    ...(kept.length === 0
      ? []
      : [[words.kept, kept.map(words.harbour).join(', ')] as const]),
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
      {route === 0 || routeless ? null : (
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
