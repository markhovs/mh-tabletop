import type { RulesProps } from '@mh-tabletop/ui';
import type { ReactNode } from 'react';

import { cardArt, characterArt, eventArt, roleArt } from '../art';
import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { type EventDeck, eventDecks, events } from '../content/events';
import { chapters, credits, lists } from '../content/how-to-play';
import { roles } from '../content/roles';
import { eventsOf, setsOf } from '../options';
import type { SetId } from '../types';
import s from './rules.module.css';

type Listed = readonly { id: string; name: string; text: string; art: string }[];
type Section = { title: string; lines: readonly string[] };

const entries = <K extends string, T extends { name: string }>(
  from: Record<K, T>,
  art: Record<K, string>,
  text: (it: T) => string,
  keep: (it: T) => boolean = () => true,
): Listed =>
  (Object.keys(from) as K[])
    .filter((id) => keep(from[id]))
    .map((id) => ({
      id,
      name: from[id].name,
      text: text(from[id]),
      art: art[id],
    }));

/** The cards and characters a set brings. */
const ofSet = (
  set: SetId,
  titles: { cards: string; characters: string },
): readonly (readonly [string, Listed])[] => [
  [
    titles.cards,
    entries(
      cards,
      cardArt,
      ({ text }) => text,
      (card) => card.set === set,
    ),
  ],
  [
    titles.characters,
    entries(
      characters,
      characterArt,
      ({ text }) => text,
      (who) => who.set === set,
    ),
  ],
];

const BASE: readonly (readonly [string, Listed])[] = [
  [lists.roles, entries(roles, roleArt, ({ goal }) => goal)],
  ...ofSet('base', lists),
];

const EVENTS = (Object.keys(eventDecks) as EventDeck[]).map(
  (deck) =>
    [
      eventDecks[deck],
      entries(
        events,
        eventArt,
        ({ text }) => text,
        (event) => event.deck === deck,
      ),
    ] as const,
);

function Sections({ sections }: { sections: readonly Section[] }) {
  return sections.map(({ title, lines }) => (
    <section key={title}>
      <h4 className={s.title}>{title}</h4>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </section>
  ));
}

function Lists({ of }: { of: readonly (readonly [string, Listed])[] }) {
  return of.map(([title, listed]) => (
    <details key={title}>
      <summary className={s.title}>{title}</summary>
      <ul className={s.list}>
        {listed.map(({ id, name, text, art }) => (
          <li key={id}>
            <img src={art} alt="" loading="lazy" draggable={false} />
            <p>
              <b>{name}.</b> {text}
            </p>
          </li>
        ))}
      </ul>
    </details>
  ));
}

/** The chapter of something that can be added, open where the table plays with it. */
function Added({
  title,
  played,
  children,
}: {
  title: string;
  played: boolean;
  children: ReactNode;
}) {
  return (
    <details data-chapter={title} open={played} className={s.chapter}>
      <summary className={s.heading}>
        <h3>{title}</h3>
        {played ? <span className={s.played}>{chapters.played}</span> : null}
      </summary>
      <div className={s.chapter}>{children}</div>
    </details>
  );
}

/** How the game is played, the base game first, then each set that can be added. */
export function Rules({ options }: RulesProps) {
  const played = setsOf(options);
  const { base, cowtown } = chapters;
  return (
    <div className={s.sheet}>
      <article data-chapter={base.title} className={s.chapter}>
        <h3 className={s.heading}>{base.title}</h3>
        <Sections sections={base.sections} />
        <Lists of={BASE} />
      </article>
      <Added title={cowtown.title} played={played.includes('cowtown')}>
        <p>{cowtown.intro}</p>
        <Sections sections={cowtown.sections} />
        <Lists
          of={ofSet('cowtown', {
            cards: lists.setCards(cowtown.title),
            characters: lists.setCharacters(cowtown.title),
          })}
        />
        <p>{cowtown.copies}</p>
      </Added>
      <Added title={chapters.events.title} played={eventsOf(options) !== 'off'}>
        <p>{chapters.events.intro}</p>
        <Sections sections={chapters.events.sections} />
        <Lists of={EVENTS} />
      </Added>
      <p className={s.credits}>{credits}</p>
    </div>
  );
}
