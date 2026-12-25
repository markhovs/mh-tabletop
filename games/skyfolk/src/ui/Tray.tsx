import { cx, type TableProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { COST } from '../content';
import { sideOf } from '../content/people';
import { PIECE_NAMES, things } from '../content/words';
import { only, plus, total } from '../goods';
import type { Good, Piece, SkyfolkIntent, SkyfolkView } from '../types';
import { bannerArt, isletArt, makeArt, sailsArt } from './art';
import { Price } from './Goods';
import { inOneRow, isTight, shapeOf } from './layout';
import { usePlaying } from './Playing';
import { namesAt, Prompt } from './Prompt';
import { hear } from './sound/play';
import s from './tray.module.css';
import { isAsked, missing, whyNot } from './turns';

type Props = TableProps<SkyfolkView, SkyfolkIntent>;

/** What you hold, what you can do and what you can build. */
export function Tray(props: Props) {
  const { view, you, stage } = props;
  const { winner, open } = usePlaying(view);
  if (you === null || view.hand === null || stage.width === 0) return null;
  const shape = shapeOf(stage);
  // Nobody learns from the tray what is still to be shown.
  const asked = open && isAsked(view);
  return (
    <div
      data-place="tray"
      className={cx(
        s.tray,
        winner !== null && s.over,
        s[shape],
        isTight(stage) && s.tight,
        asked && view.step.kind === 'discard' && s.giving,
        shape === 'large' && inOneRow(stage) && s.row,
      )}
    >
      {shape === 'short' ? null : <Prompt {...props} />}
      <Hand {...props} />
      {view.step.kind === 'steal' && asked ? (
        <Victims {...props} from={view.step.from} />
      ) : (
        <Make {...props} />
      )}
    </div>
  );
}

/** Your goods, each on an islet of its own. */
function Hand({ view, you }: Props) {
  const { now, open, plan, change } = usePlaying(view);
  const owed =
    you !== null && open && view.step.kind === 'discard' ? (view.step.owes[you] ?? 0) : 0;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div role="group" aria-label={things.hand} className={s.hand}>
      {(now.hand ?? []).map((held, i) => {
        const good = i as Good;
        const giving = owed > 0 ? plan.giving[good] : 0;
        const left = held - giving;
        const picture = (
          <>
            <img src={isletArt(good)} alt="" data-ambient />
            <b key={left}>{left}</b>
            {giving > 0 ? <i>−{giving}</i> : null}
          </>
        );
        const shared = {
          'data-spot': `hand-${good}`,
          className: cx(s.good, left === 0 && s.none),
          style: { '--i': i } as CSSProperties,
        };
        return owed > 0 ? (
          <button
            key={good}
            type="button"
            {...shared}
            aria-label={things.giveOne(good, left)}
            disabled={left === 0 || total(plan.giving) >= owed}
            onClick={() => {
              hear('tap');
              change({ giving: plus(plan.giving, only(good)) });
            }}
          >
            {picture}
          </button>
        ) : (
          <div key={good} {...shared} role="img" aria-label={things.held(held, good)}>
            {picture}
          </div>
        );
      })}
    </div>
  );
}

const THINGS = ['bridge', 'cottage', 'windmill', 'card'] as const;
/** More than this is easier put together in the trade itself. */
const MOST_WANTED = 2;

/** What can be built, with what it costs. */
function Make({ view, send, pending, connected }: Props) {
  const { open, plan, change } = usePlaying(view);
  const yours = open && isAsked(view) && view.step.kind === 'act';
  const free = view.step.kind === 'bridges' || view.step.kind === 'bridge';
  const press = (what: Piece | 'card') => {
    hear('tap');
    const reason = whyNot(view, what);
    if (reason === null) {
      if (what === 'card') {
        if (pending === null && connected) send({ type: 'buy' });
        change({ tool: null, chosen: null, note: null, panel: null });
      } else
        change({
          tool: plan.tool === what ? null : what,
          chosen: null,
          note: null,
          panel: null,
        });
      return;
    }
    const lacks = missing(view, what);
    const lacking = total(lacks);
    change({
      tool: null,
      chosen: null,
      note: reason,
      panel:
        lacking > 0 && lacking <= MOST_WANTED ? { kind: 'trade', want: lacks } : null,
    });
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div role="group" aria-label={things.build} className={s.make}>
      {THINGS.map((what, i) => {
        const lacks = missing(view, what);
        const can = yours && whyNot(view, what) === null;
        return (
          <button
            key={what}
            type="button"
            aria-label={things.make(what, lacks)}
            aria-pressed={plan.tool === what}
            disabled={!yours}
            className={cx(s.thing, can && s.can, yours && s.yours, free && s.wait)}
            style={{ '--i': i } as CSSProperties}
            onClick={() => press(what)}
          >
            <span className={s.model} data-ambient>
              <img src={makeArt(what)} alt="" className={s.piece} />
              {what === 'windmill' ? (
                <img src={sailsArt} alt="" className={s.sails} />
              ) : null}
            </span>
            <em>{PIECE_NAMES[what]}</em>
            <span className={s.price} data-place="price">
              <Price cost={COST[what]} lacks={lacks} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Whoever lives at the storm, to take a good from. */
function Victims(props: Props & { from: readonly string[] }) {
  const { view, from, send, pending, connected } = props;
  const { open, now } = usePlaying(view);
  const nameOf = namesAt(props);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div role="group" aria-label={things.build} className={s.make}>
      {from.map((id) => (
        <button
          key={id}
          type="button"
          disabled={!open || pending !== null || !connected}
          aria-label={things.takeFrom(nameOf(id), now.holds[id]?.goods ?? 0)}
          className={cx(s.thing, s.can, s.yours)}
          onClick={() => {
            hear('tap');
            send({ type: 'steal', from: id });
          }}
        >
          <span className={s.model} data-ambient>
            <img src={bannerArt(sideOf(view.players, id))} alt="" className={s.piece} />
          </span>
          <em className={s.who}>{nameOf(id)}</em>
        </button>
      ))}
    </div>
  );
}
