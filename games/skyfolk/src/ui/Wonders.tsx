import { cx, type TableProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { SIDES, sideOf } from '../content/people';
import { buttons, capital, WONDER_WORDS, wonderWords as words } from '../content/words';
import { none, total } from '../goods';
import { type SkyfolkIntent, type SkyfolkView, WONDERS, type Wonder } from '../types';
import { STEP_COST, STEPS } from '../wonders';
import { Button } from './Button';
import { GoodsRow, Price } from './Goods';
import { Icon } from './Icon';
import { Panel } from './Panel';
import { usePlaying } from './Playing';
import { namesAt } from './Prompt';
import { hear } from './sound/play';
import { canBuildWonder, lacksForStep, mayAttack, toClaim } from './turns';
import s from './wonders.module.css';

type Props = TableProps<SkyfolkView, SkyfolkIntent>;

/** What only this map has to do: the list of the wonders, or an attack on the raiders. It shines when you can. */
export function MapKnob({
  view,
  place,
  small,
}: {
  view: SkyfolkView;
  place: CSSProperties;
  /** There is only room for its sign. */
  small: boolean;
}) {
  const { plan, change, open } = usePlaying(view);
  const wonders = view.wonders !== undefined;
  const attack = open && plan.tool === null && mayAttack(view);
  // Your cards lie over all of the island.
  if ((!wonders && !attack) || plan.panel?.kind === 'cards') return null;
  const shown = plan.panel?.kind === 'wonders';
  return (
    <button
      type="button"
      data-place="map-knob"
      aria-expanded={wonders ? shown : undefined}
      className={cx(s.knob, (attack || (open && canBuildWonder(view))) && s.ready)}
      style={place}
      onClick={() => {
        hear('tap');
        if (attack) change({ panel: null, note: null, tool: 'attack' });
        else change({ panel: shown ? null : { kind: 'wonders', first: null } });
      }}
    >
      <Icon name={attack ? 'bolt' : 'wonder'} />
      <span className={small ? 'sr-only' : undefined}>
        {attack ? buttons.attack : buttons.wonders}
      </span>
    </button>
  );
}

/** Every wonder: what it needs and costs, who builds it and how far it is. */
export function WondersPanel(props: Props & { first: Wonder | null }) {
  const { view, you, send, pending, connected, stage, insets, first } = props;
  const { now, change, open } = usePlaying(view);
  const nameOf = namesAt(props);
  const free = open ? toClaim(view) : [];
  const lacks = open ? lacksForStep(view) : null;
  const busy = pending !== null || !connected;
  const all = WONDERS.flatMap((wonder) => {
    const rising = now.wonders?.[wonder];
    return rising === undefined ? [] : [{ wonder, ...rising }];
  });
  // The one that was tapped, then your own, then those you can choose.
  const rank = ({ wonder, by }: (typeof all)[number]) =>
    wonder === first ? 0 : by !== null && by === you ? 1 : free.includes(wonder) ? 2 : 3;
  return (
    <Panel
      title={words.title}
      onClose={() => change({ panel: null })}
      stage={stage}
      insets={insets}
    >
      <p>{words.text}</p>
      {now.hand === null ? null : (
        <div className={s.hand}>
          <GoodsRow goods={now.hand} />
        </div>
      )}
      <ul className={s.list}>
        {all
          .toSorted((a, b) => rank(a) - rank(b))
          .map(({ wonder, by, level }) => {
            const cost = STEP_COST[wonder];
            const yours = by !== null && by === you;
            const { name } = WONDER_WORDS[wonder];
            return (
              <li key={wonder}>
                <h3>{name}</h3>
                <Steps
                  level={level}
                  colour={by === null ? null : SIDES[sideOf(view.players, by)].colour}
                />
                <p>
                  {by === null
                    ? words.needs(wonder)
                    : yours
                      ? words.yours
                      : words.by(capital(nameOf(by)))}
                </p>
                <span className={s.cost}>
                  <span className="sr-only">{words.cost(cost)}</span>
                  <Price cost={cost} lacks={yours && lacks !== null ? lacks : none()} />
                </span>
                {free.includes(wonder) ? (
                  <Button
                    disabled={busy}
                    aria-label={words.chooses(wonder)}
                    onClick={() => send({ type: 'claim', wonder })}
                  >
                    {words.choose}
                  </Button>
                ) : null}
                {yours && lacks !== null ? (
                  <Button
                    gold
                    disabled={busy || total(lacks) > 0}
                    onClick={() => send({ type: 'raise' })}
                  >
                    {words.build(level + 1)}
                  </Button>
                ) : null}
              </li>
            );
          })}
      </ul>
    </Panel>
  );
}

const Steps = ({ level, colour }: { level: number; colour: string | null }) => (
  <span role="img" aria-label={words.steps(level)} className={s.steps}>
    {Array.from({ length: STEPS }, (_, i) => (
      <i
        // biome-ignore lint/suspicious/noArrayIndexKey: a step is its place
        key={i}
        style={colour !== null && i < level ? { background: colour } : undefined}
      />
    ))}
  </span>
);
