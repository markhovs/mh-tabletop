import { COST } from '../content';
import { costs, credits, intro, sections, worth } from '../content/how-to-play';
import { goodsText, PIECE_NAMES } from '../content/words';
import { makeArt } from './art';
import s from './rules.module.css';

/** How the game is played. */
export const Rules = () => (
  <article className={s.sheet}>
    <p>{intro}</p>
    <h3>{costs}</h3>
    <ul className={s.things}>
      {(['bridge', 'airship', 'cottage', 'windmill', 'card'] as const).map((what) => (
        <li key={what}>
          <img src={makeArt(what)} alt="" />
          <div>
            <b>{PIECE_NAMES[what]}</b>
            <span>{goodsText(COST[what])}</span>
            <p>{worth[what]}</p>
          </div>
        </li>
      ))}
    </ul>
    {sections.map(({ title, lines }) => (
      <section key={title}>
        <h3>{title}</h3>
        <ul className={s.lines}>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    ))}
    <p className={s.credits}>{credits}</p>
  </article>
);
