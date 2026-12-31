import { cx, Owl, type PlayerProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { isLarge } from '../content';
import { SIDES, SIGNS, sideOf } from '../content/people';
import { things } from '../content/words';
import { allStormshipsOf } from '../lines';
import type { SkyfolkIntent, SkyfolkView } from '../types';
import { levelOf } from '../wonders';
import { clothOf, kiteArt } from './art';
import s from './banner.module.css';
import { Die } from './Die';
import { nearTo } from './finale';
import { Icon, type IconName } from './Icon';
import { Lanterns } from './Lanterns';
import { useLoot } from './loot';
import { usePlaying } from './Playing';
import { hear } from './sound/play';
import { pointsSeen, type Shown } from './staging';
import { givesBack } from './storm';
import { toThrow } from './turns';

type Props = PlayerProps<SkyfolkView, SkyfolkIntent>;

/** A player at the table: a cloth with their points. Your own seat below is only your owl. */
export const Seat = (props: Props) =>
  props.seatId === props.view.you ? <Self {...props} /> : <Banner {...props} />;

const Self = ({ owl, name, view, seatId }: Props) => (
  <div className={s.seat}>
    <div
      className={s.self}
      style={{ '--side': SIDES[sideOf(view.players, seatId)].colour } as CSSProperties}
    >
      <span className={s.owl}>
        <Owl owl={owl} />
      </span>
      <b>{name}</b>
    </div>
  </div>
);

/** What a map counts for everyone besides points: kites, stormships, or the steps of a wonder. */
function tallyOf(
  now: Shown,
  id: string,
): { count: number; icon: IconName | null; words: string } | null {
  if (now.kites !== undefined) {
    const count = now.kites[id] ?? 0;
    return { count, icon: null, words: things.kites(count) };
  }
  if (now.roosts !== undefined) {
    const count = allStormshipsOf(now, id).length;
    return { count, icon: 'bolt', words: things.stormships(count) };
  }
  if (now.wonders !== undefined) {
    const count = levelOf(now, id);
    return { count, icon: 'wonder', words: things.wonder(count) };
  }
  return null;
}

/** A cloth in someone's colour that hangs from the sky: points, goods, hidden cards, prizes. */
export function Banner({
  seatId: id,
  name,
  owl,
  view,
  send,
  pending,
  connected,
}: Pick<Props, 'seatId' | 'name' | 'view' | 'send' | 'pending' | 'connected'> &
  Partial<Pick<Props, 'owl'>>) {
  const { now, plan, change, winner, flares } = usePlaying(view);
  const side = sideOf(view.players, id);
  const over = view.step.kind === 'over';
  const holds = now.holds[id] ?? { goods: 0, cards: 0 };
  const points = pointsSeen(now, id, view.you);
  const [route, circle] = [now.route === id, now.circle === id];
  const next = now.next === id && !over;
  const loot = useLoot({ view, send });
  const victim = loot.from.includes(id) && pending === null && connected;
  const kites = now.kites === undefined ? null : (now.kites[id] ?? 0);
  const tally = tallyOf(now, id);
  const threw = now.throws?.thrown[id];
  const turns =
    now.turn === id ||
    // While everyone throws, the table waits for whoever has not.
    (now.throws !== null && now.turn === null && toThrow(now.throws).includes(id));
  const shown = plan.panel?.kind === 'person' && plan.panel.id === id;
  const press = () => {
    hear('tap');
    if (victim) loot.choose(id);
    else change({ panel: shown ? null : { kind: 'person', id } });
  };
  return (
    <button
      type="button"
      data-spot={id === view.you ? undefined : `player-${id}`}
      data-place="banner"
      aria-label={
        victim
          ? things.takeFrom(name, holds.goods, kites ?? 0)
          : threw !== undefined
            ? things.threw(name, ...threw)
            : things.player(
                name,
                points,
                holds.goods,
                holds.cards,
                tally?.words ?? null,
                route,
                circle,
                next,
              )
      }
      aria-expanded={shown}
      onClick={press}
      className={cx(
        s.banner,
        turns && !over && s.turn,
        next && s.next,
        isLarge(view.players.length) && s.many,
        tally !== null && s.flies,
        victim && (loot.victim === null || loot.victim === id) && s.victim,
        points >= nearTo(view.goal) && s.near,
        givesBack(now, view, id) && s.heavy,
        flares.some(({ by }) => by === id) && s.calls,
        // The sky belongs to the winner's flag now, and the result says the rest.
        winner !== null && s.away,
      )}
    >
      <span className={s.cloth} style={clothOf(side)} data-place="cloth" data-ambient>
        {now.throws === null ? (
          <>
            <Lanterns lit={points} goal={view.goal} />
            <span
              className={s.points}
              data-spot={tally === null ? `flag-${id}` : undefined}
            >
              <b>{points}</b>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
                <path d={SIGNS[SIDES[side].sign]} />
              </svg>
            </span>
            <span className={s.holds} data-place="holds">
              <span>
                <Icon name="goods" />
                {holds.goods}
              </span>
              {holds.cards > 0 ? (
                <span>
                  <Icon name="landmark" />
                  {holds.cards}
                </span>
              ) : null}
            </span>
            <span className={s.prizes}>
              {tally === null ? null : (
                <span className={s.kites} data-spot={`flag-${id}`} data-place="kites">
                  {tally.icon === null ? (
                    <img src={kiteArt} alt="" />
                  ) : (
                    <Icon name={tally.icon} />
                  )}
                  {tally.count}
                </span>
              )}
              {route ? <Icon name="route" /> : null}
              {circle ? <Icon name="circle" /> : null}
            </span>
          </>
        ) : threw === undefined ? null : (
          <>
            <b className={s.sum}>{threw[0] + threw[1]}</b>
            <span className={s.dice}>
              <Die value={threw[0]} />
              <Die value={threw[1]} />
            </span>
          </>
        )}
      </span>
      <span className={s.name}>
        {owl === undefined ? null : (
          <span className={s.face}>
            <Owl owl={owl} />
          </span>
        )}
        <span>{name}</span>
      </span>
      {next ? (
        <span className={s.tag} data-place="next">
          {things.next}
        </span>
      ) : null}
    </button>
  );
}
