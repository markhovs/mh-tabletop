import { cx } from '@mh-tabletop/ui';
import { characterArt } from '../art';
import s from './bill.module.css';
import { SuitMark } from './Drawn';
import { Press } from './Press';
import type { Outcome } from './play';
import type { BillContent } from './sign';

/**
 * What the sign grows into when something is up to you: a paper bill about the
 * card you hold up, or the question itself with your ways to answer it.
 */
export function Bill({
  bill: { card, title, text, hint, buttons, asking, portrait },
  busy,
  act,
}: {
  bill: BillContent;
  busy: boolean;
  act(outcome: Outcome): void;
}) {
  return (
    <section
      aria-label={title}
      className={cx(s.bill, (text === null || asking) && s.question)}
    >
      {portrait === undefined ? null : (
        <img src={characterArt[portrait]} alt="" className={s.portrait} />
      )}
      <div className={s.words} aria-live="polite">
        <h3 className={s.title}>{title}</h3>
        {text === null ? null : <p>{text}</p>}
        {hint === null ? null : <p className={s.hint}>{hint}</p>}
      </div>
      {buttons.length === 0 ? null : (
        <div className={s.buttons}>
          {buttons.map(({ label, to, quiet, suit }) => (
            <Press
              quiet={quiet === true}
              // A new card is a new question, which nobody should answer by the last tap.
              key={`${card} ${label}`}
              disabled={busy || to === null}
              onClick={() => {
                if (to !== null) act(to);
              }}
            >
              {suit === undefined ? (
                label
              ) : (
                <span
                  role="img"
                  aria-label={label}
                  className={cx(s.suit, (suit === '♥' || suit === '♦') && s.red)}
                >
                  <SuitMark suit={suit} />
                </span>
              )}
            </Press>
          ))}
        </div>
      )}
    </section>
  );
}
