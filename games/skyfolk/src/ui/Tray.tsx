import { cx, type TableProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { COST } from '../content';
import { sideOf } from '../content/people';
import { buttons, PIECE_NAMES, says, things } from '../content/words';
import { has, only, plus, total } from '../goods';
import type { Good, Piece, SkyfolkIntent, SkyfolkView } from '../types';
import { bannerArt, isletArt, kiteArt, makeArt, sailsArt } from './art';
import { Price } from './Goods';
import { Icon } from './Icon';
import { inOneRow, isTight, shapeOf } from './layout';
import { useLoot } from './loot';
import { usePlaying } from './Playing';
import { namesAt, owedBy, Prompt } from './Prompt';
import { hear } from './sound/play';
import s from './tray.module.css';
import { canSail, isAsked, missing, whyNot } from './turns';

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
        asked && owedBy(view) > 0 && s.giving,
        view.board.map !== undefined && s.five,
        shape === 'large' && inOneRow(stage) && s.row,
      )}
    >
      {shape === 'short' ? null : <Prompt {...props} />}
      <Hand {...props} />
      {view.step.kind === 'steal' && asked ? <Victims {...props} /> : <Make {...props} />}
    </div>
  );
}

/** Your goods, each on an islet of its own. You also give some back here, or take more. */
function Hand({ view }: Props) {
  const { now, open, plan, change } = usePlaying(view);
  const owed = open && isAsked(view) ? owedBy(view) : 0;
  const takes = view.step.kind === 'golden';
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div role="group" aria-label={things.hand} className={s.hand}>
      {(now.hand ?? []).map((held, i) => {
        const good = i as Good;
        const giving = owed > 0 ? plan.giving[good] : 0;
        const left = held + (takes ? giving : -giving);
        const more = plus(plan.giving, only(good));
        const none = takes ? !has(view.stock, more) : left === 0;
        const picture = (
          <>
            <img src={isletArt(good)} alt="" data-ambient />
            <b key={left}>{left}</b>
            {giving > 0 ? (
              <i>
                {takes ? '+' : '−'}
                {giving}
              </i>
            ) : null}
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
            aria-label={takes ? things.takeOne(good, giving) : things.giveOne(good, left)}
            disabled={none || total(plan.giving) >= owed}
            onClick={() => {
              hear('tap');
              change({ giving: more });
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
const MAP_THINGS = ['bridge', 'airship', 'cottage', 'windmill', 'card'] as const;
/** More than this is easier put together in the trade itself. */
const MOST_WANTED = 2;

/** What can be built, with what it costs. */
function Make({ view, send, pending, connected }: Props) {
  const { open, plan, change } = usePlaying(view);
  const yours = open && isAsked(view) && view.step.kind === 'act';
  const press = (what: Piece | 'card') => {
    hear('tap');
    const reason = whyNot(view, what);
    // Whoever can't build another airship may still move one.
    if (what === 'airship' && reason !== null && canSail(view)) {
      const tool = plan.tool === 'sail' ? null : 'sail';
      change({ tool, from: null, chosen: null, note: null, panel: null });
      return;
    }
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
  const all = view.board.map === undefined ? THINGS : MAP_THINGS;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div role="group" aria-label={things.build} className={s.make}>
      {all.map((what, i) => {
        const lacks = missing(view, what);
        const can =
          yours && (whyNot(view, what) === null || (what === 'airship' && canSail(view)));
        const isOn = plan.tool === what || (what === 'airship' && plan.tool === 'sail');
        return (
          <button
            key={what}
            type="button"
            aria-label={things.make(what, lacks)}
            aria-pressed={isOn}
            disabled={!yours}
            className={cx(s.thing, can && s.can, yours && s.yours)}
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

/** Whoever lives at the storm, to take a good from; or what someone at the raider has. */
function Victims(props: Props) {
  const { view, pending, connected } = props;
  const { now } = usePlaying(view);
  const { from, victim, all, take, choose } = useLoot(props);
  const nameOf = namesAt(props);
  const busy = pending !== null || !connected;
  if (victim !== null)
    return (
      // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
      <div role="group" aria-label={says.what(nameOf(victim))} className={s.make}>
        {all.map((what) => (
          <button
            key={what}
            type="button"
            disabled={busy}
            className={cx(s.thing, s.can, s.yours)}
            onClick={() => {
              hear('tap');
              take(victim, what);
            }}
          >
            <span className={s.model} data-ambient>
              {what === 'kite' ? (
                <img src={kiteArt} alt="" className={s.piece} />
              ) : (
                <Icon name="goods" className={cx(s.piece, s.unknown)} />
              )}
            </span>
            <em>{buttons[what]}</em>
          </button>
        ))}
      </div>
    );
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div
      role="group"
      aria-label={
        view.step.kind === 'steal' && view.step.kites !== undefined
          ? says.rob
          : says.steal
      }
      className={s.make}
    >
      {from.map((id) => (
        <button
          key={id}
          type="button"
          disabled={busy}
          aria-label={things.takeFrom(
            nameOf(id),
            now.holds[id]?.goods ?? 0,
            now.kites?.[id],
          )}
          className={cx(s.thing, s.can, s.yours)}
          onClick={() => {
            hear('tap');
            choose(id);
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
