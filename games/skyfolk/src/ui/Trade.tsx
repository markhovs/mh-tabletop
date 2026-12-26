import { cx, type TableProps } from '@mh-tabletop/ui';
import { useState } from 'react';

import { boxFor } from '../content';
import { capital, trading as words } from '../content/words';
import {
  ALL_GOODS,
  fitsRates,
  gains,
  gives,
  has,
  isTrade,
  minus,
  none,
  only,
  plus,
  reversed,
  sameTrade,
  total,
} from '../goods';
import { ratesOf } from '../island';
import type { Answer, Goods, SkyfolkIntent, SkyfolkView, Trade } from '../types';
import { Button, Knob } from './Button';
import { GoodPicture, GoodsRow } from './Goods';
import { Dot, Panel, Row } from './Panel';
import { usePlaying } from './Playing';
import { namesAt } from './Prompt';
import s from './trade.module.css';

type Props = TableProps<SkyfolkView, SkyfolkIntent>;

/** A trade as you see it: what you get is above zero, what you give is below. */
function Sides({
  trade,
  hand,
  rates,
  most,
  onChange,
}: {
  trade: Trade;
  hand: Goods;
  rates?: Goods;
  /** There is no more of a good in the game than this. */
  most: number;
  onChange(trade: Trade): void;
}) {
  return (
    <>
      <p className={s.axis}>
        <b className={s.get}>{words.get}</b>
        <b className={s.give}>{words.give}</b>
      </p>
      <p aria-live="polite" className="sr-only">
        {total(gains(trade)) + total(gives(trade)) === 0 ? '' : words.so(trade)}
      </p>
      <div className={s.sides}>
        {ALL_GOODS.map((good) => {
          const n = trade[good];
          return (
            <div key={good}>
              <Knob
                aria-label={words.more(good)}
                disabled={n >= most}
                onClick={() => onChange(plus(trade, only(good)))}
              >
                +
              </Knob>
              <GoodPicture good={good} />
              <b className={cx(n > 0 && s.get, n < 0 && s.give)}>
                {n > 0 ? `+${n}` : n < 0 ? `−${-n}` : 0}
              </b>
              <Knob
                aria-label={words.less(good)}
                disabled={hand[good] + n <= 0}
                onClick={() => onChange(minus(trade, only(good)))}
              >
                −
              </Knob>
              <small>
                {words.have(hand[good])}
                {rates === undefined ? null : (
                  <>
                    <br />
                    {words.rate(rates[good])}
                  </>
                )}
              </small>
            </div>
          );
        })}
      </div>
    </>
  );
}

const Deal = ({ trade }: { trade: Trade }) => (
  <div className={s.deal}>
    <div>
      <small>{words.youGet}</small>
      <GoodsRow goods={gains(trade)} />
    </div>
    <div>
      <small>{words.youGive}</small>
      <GoodsRow goods={gives(trade)} giving />
    </div>
  </div>
);

/** Your turn: put a trade together, offer it to everyone, or take it to the supply. */
export function TradePanel(props: Props & { want: Goods }) {
  const { view, you, send, pending, connected, stage, insets, want } = props;
  const { change } = usePlaying(view);
  const { offer, answers } = view.talk;
  const [draft, setDraft] = useState<Trade>(() => offer?.trade ?? want);
  const hand = view.hand ?? none();
  const most = boxFor(view.players.length).supply;
  const rates = you === null ? none() : ratesOf(view, you);
  const busy = pending !== null || !connected;
  const isMine = you !== null && has(hand, gives(draft));
  // The view says 2 where the supply has that many or more.
  const stocked = ALL_GOODS.every(
    (good) => draft[good] <= view.stock[good] || view.stock[good] === 2,
  );
  const withSupply = isMine && fitsRates(draft, rates) && stocked;
  const close = () => change({ panel: null });

  // With one good wanted and nothing given yet, the supply's price is one tap away.
  const wanted = ALL_GOODS.find((good) => draft[good] > 0);
  const quick =
    wanted !== undefined && total(draft) === 1 && total(gains(draft)) === 1
      ? ALL_GOODS.filter((good) => good !== wanted && hand[good] >= rates[good])
      : [];
  const others = view.players.filter((id) => id !== you);
  // What others thought of by themselves is there without an offer, too.
  const ideas = others.filter((id) => offer !== null || answers[id] !== undefined);

  return (
    <Panel title={words.title} onClose={close} stage={stage} insets={insets}>
      {offer === null ? (
        <Sides trade={draft} hand={hand} rates={rates} most={most} onChange={setDraft} />
      ) : (
        <Deal trade={offer.trade} />
      )}
      {offer === null && quick.length > 0 ? (
        <p className={s.quick}>
          {words.quick}
          {quick.map((good) => (
            <Button
              key={good}
              aria-label={words.quickly(rates[good], good)}
              onClick={() => setDraft(minus(draft, only(good, rates[good])))}
            >
              <span>
                {rates[good]}
                <GoodPicture good={good} />
              </span>
            </Button>
          ))}
        </p>
      ) : null}
      {ideas.length === 0 ? null : (
        <ul className={s.answers}>
          {ideas.map((id) => (
            <Reply
              key={id}
              id={id}
              answer={answers[id]}
              {...props}
              busy={busy}
              onDeal={(trade) => {
                send({ type: 'deal', with: id, trade });
                close();
              }}
            />
          ))}
        </ul>
      )}
      <Row>
        {view.second ? null : offer === null ? (
          <Button
            gold={!withSupply}
            disabled={busy || !isMine || !isTrade(draft)}
            onClick={() => send({ type: 'offer', trade: draft })}
          >
            {words.ask}
          </Button>
        ) : (
          <Button
            disabled={busy}
            onClick={() => {
              setDraft(offer.trade);
              send({ type: 'withdraw' });
            }}
          >
            {words.change}
          </Button>
        )}
        {offer === null ? (
          <Button
            gold={withSupply}
            disabled={busy || !withSupply}
            onClick={() => {
              send({ type: 'supply', trade: draft });
              close();
            }}
          >
            {words.supply}
          </Button>
        ) : null}
      </Row>
    </Panel>
  );
}

/** What someone says to your offer. */
function Reply({
  id,
  answer,
  busy,
  onDeal,
  ...props
}: Props & {
  id: string;
  answer: Answer | undefined;
  busy: boolean;
  onDeal(trade: Trade): void;
}) {
  const { view, send } = props;
  const name = capital(namesAt(props)(id));
  const trade = answer?.kind === 'trade' ? answer.trade : view.talk.offer?.trade;
  const can = trade !== undefined && has(view.hand ?? none(), gives(trade));
  return (
    <li>
      <Dot players={view.players} id={id} />
      <b>{name}</b>
      <span className={s.words}>
        {answer === undefined ? (
          words.thinking
        ) : answer.kind === 'trade' ? (
          <>
            {words.only} <GoodsRow goods={gains(answer.trade)} />
            <GoodsRow goods={gives(answer.trade)} giving />
          </>
        ) : (
          words[answer.kind]
        )}
      </span>
      {trade === undefined || answer === undefined || answer.kind === 'no' ? null : (
        <span className={s.reply}>
          {answer.kind === 'trade' ? (
            <Button disabled={busy} onClick={() => send({ type: 'decline', with: id })}>
              {words.no}
            </Button>
          ) : null}
          <Button
            gold
            disabled={busy || !can}
            aria-label={words.tradeWith(name)}
            onClick={() => onDeal(trade)}
          >
            {words.agree}
          </Button>
        </span>
      )}
    </li>
  );
}

/** Someone else's turn: what they offer, or an idea of your own. */
export function OfferPanel(props: Props & { idea: boolean }) {
  const { view, send, pending, connected, stage, insets, idea } = props;
  const { change } = usePlaying(view);
  const { offer } = view.talk;
  const name = capital(namesAt(props)(view.turn));
  // Seen from your side: what they give is what you get.
  const theirs = offer === null ? null : reversed(offer.trade);
  const [draft, setDraft] = useState<Trade | null>(() =>
    idea ? (theirs ?? none()) : null,
  );
  const hand = view.hand ?? none();
  const most = boxFor(view.players.length).supply;
  const busy = pending !== null || !connected;
  const close = () => change({ panel: null });
  const propose = (trade: Trade) => {
    send({ type: 'propose', trade: reversed(trade) });
    close();
  };
  const title = (
    <>
      <Dot players={view.players} id={view.turn} />
      {offer === null ? words.propose(name) : words.offers(name)}
    </>
  );

  if (draft !== null || offer === null || theirs === null) {
    const trade = draft ?? none();
    const same = theirs !== null && sameTrade(trade, theirs);
    return (
      <Panel
        title={title}
        {...(offer === null || idea ? { onClose: close } : {})}
        stage={stage}
        insets={insets}
      >
        <Sides trade={trade} hand={hand} most={most} onChange={setDraft} />
        <Row>
          {offer === null ? null : (
            <Button onClick={() => setDraft(null)}>{words.back}</Button>
          )}
          <Button
            gold
            disabled={busy || same || !isTrade(trade) || !has(hand, gives(trade))}
            onClick={() => propose(trade)}
          >
            {offer === null ? words.send : words.instead}
          </Button>
        </Row>
      </Panel>
    );
  }
  const can = has(hand, gives(theirs));
  const answer = (yes: boolean) => {
    send({ type: 'answer', offer: offer.id, yes });
    close();
  };
  return (
    <Panel title={title} stage={stage} insets={insets}>
      <Deal trade={theirs} />
      {can ? null : <p className={s.cannot}>{words.cannot}</p>}
      <Row>
        <Button disabled={busy} onClick={() => answer(false)}>
          {words.no}
        </Button>
        <Button onClick={() => setDraft(theirs)}>{words.change}</Button>
        <Button gold disabled={busy || !can} onClick={() => answer(true)}>
          {words.yes}
        </Button>
      </Row>
    </Panel>
  );
}
