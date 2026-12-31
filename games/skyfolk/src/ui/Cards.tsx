import { cx, type TableProps } from '@mh-tabletop/ui';
import { useState } from 'react';

import { isLandmark } from '../content';
import { buttons, CARDS, cardText, goodName, cardWords as words } from '../content/words';
import { ALL_GOODS, has, none, only, plus, total } from '../goods';
import { nextToArm } from '../lines';
import {
  ACTIONS,
  type Action,
  type CardKind,
  type SkyfolkIntent,
  type SkyfolkView,
} from '../types';
import { Button } from './Button';
import { Card } from './Card';
import s from './card.module.css';
import { GoodPicture } from './Goods';
import { Panel, Row } from './Panel';
import { usePlaying } from './Playing';

type Props = TableProps<SkyfolkView, SkyfolkIntent>;

/** Why a card must wait, or `null` when it can be played now. */
function whyWait(
  view: SkyfolkView,
  card: CardKind,
  fresh: boolean,
  open: boolean,
): string | null {
  if (view.turn !== view.you) return words.onTurn;
  if (fresh) return words.notYet;
  if (view.carded) return words.once;
  if (
    card === 'stormcaller' &&
    view.roosts !== undefined &&
    nextToArm(view, view.turn) === null
  )
    return words.noAirship;
  const { kind } = view.step;
  return open && (kind === 'act' || kind === 'roll') ? null : words.notNow;
}

/** The cards you drew, which nobody else sees. */
export function CardsPanel({
  view,
  you,
  send,
  pending,
  connected,
  stage,
  insets,
}: Props) {
  const { change, open } = usePlaying(view);
  const cards = view.cards ?? [];
  const raided = view.roosts !== undefined;
  const play = (card: Action) => {
    if (card === 'windfall' || card === 'gathering')
      change({ panel: { kind: 'pick', card } });
    else {
      send({ type: 'play', card });
      change({ panel: null, tool: null, chosen: null, note: null });
    }
  };
  return (
    <Panel
      bare
      title={words.title}
      onClose={() => change({ panel: null })}
      stage={stage}
      insets={insets}
    >
      {cards.length === 0 ? <p>{words.none}</p> : null}
      <div className={s.fan}>
        {cards.map(({ kind, fresh }, i) => {
          const wait = whyWait(view, kind, fresh, open);
          const action = ACTIONS.find((name) => name === kind);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: two of the same are the same
            <Card key={i} kind={kind} text={cardText(kind, raided)}>
              {isLandmark(kind) || action === undefined ? (
                <em>{words.hidden}</em>
              ) : wait === null ? (
                <Button
                  gold
                  disabled={pending !== null || !connected}
                  aria-label={`${words.play} ${CARDS[kind].name}`}
                  onClick={() => play(action)}
                >
                  {words.play}
                </Button>
              ) : (
                <em>{wait}</em>
              )}
            </Card>
          );
        })}
      </div>
      {raided ? null : <p>{words.callers(view.callers[you ?? ''] ?? 0)}</p>}
    </Panel>
  );
}

/** Which goods a card is played for. */
export function PickPanel({
  view,
  send,
  pending,
  connected,
  stage,
  insets,
  card,
}: Props & { card: 'windfall' | 'gathering' }) {
  const { change } = usePlaying(view);
  const [goods, setGoods] = useState(none);
  const isWindfall = card === 'windfall';
  const count = isWindfall ? Math.min(2, total(view.stock)) : 1;
  const chosen = total(goods);
  return (
    <Panel
      title={CARDS[card].name}
      onClose={() => change({ panel: null })}
      stage={stage}
      insets={insets}
    >
      <p>{isWindfall ? words.choose(count) : words.name}</p>
      <div className={s.pick}>
        {ALL_GOODS.map((good) => (
          <button
            key={good}
            type="button"
            aria-label={isWindfall ? `${goodName(good)}, ${goods[good]}` : goodName(good)}
            aria-pressed={goods[good] > 0}
            disabled={
              isWindfall && (chosen >= count || !has(view.stock, plus(goods, only(good))))
            }
            className={cx(goods[good] > 0 && s.on)}
            onClick={() => setGoods(isWindfall ? plus(goods, only(good)) : only(good))}
          >
            <GoodPicture good={good} />
            {isWindfall ? <b>{goods[good] || ''}</b> : null}
            <small>{goodName(good)}</small>
          </button>
        ))}
      </div>
      <Row>
        <Button onClick={() => change({ panel: { kind: 'cards' } })}>
          {buttons.back}
        </Button>
        {isWindfall && chosen > 0 ? (
          <Button onClick={() => setGoods(none())}>{words.clear}</Button>
        ) : null}
        <Button
          gold
          disabled={pending !== null || !connected || chosen !== count}
          onClick={() => {
            const good = ALL_GOODS.find((one) => goods[one] > 0) ?? 0;
            send(
              isWindfall
                ? { type: 'play', card: 'windfall', goods }
                : { type: 'play', card: 'gathering', good },
            );
            change({ panel: null, tool: null, chosen: null, note: null });
          }}
        >
          {words.play}
        </Button>
      </Row>
    </Panel>
  );
}
