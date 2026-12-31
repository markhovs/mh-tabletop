import type { SettingsProps } from '@mh-tabletop/ui';
import { type ReactNode, useId, useState } from 'react';

import { waysToLay } from '../../board';
import { isLarge } from '../../content';
import { ISLAND, MAP_WORDS, words } from '../../content/settings';
import { type Chart, chartOf, mapFor } from '../../maps';
import airship from '../art/make-airship.webp';
import { type Choice, COUNT, changesWhenLarge, choiceOf, layoutWords } from './choice';
import { Picture } from './Picture';
import styles from './settings.module.css';

const CHARTS = Object.keys(MAP_WORDS) as Chart[];

/** What the host chooses: expansions, then a map, then how it is laid, as far as each matters. */
export function Fields({ options, players, disabled, onChange }: SettingsProps) {
  const count = players !== null && players >= 3 ? players : COUNT;
  const choice = choiceOf(options, count);
  const { chart, ways, way, goal } = choice;
  /** The map to come back to when Skyfarers is switched on again. */
  const [last, setLast] = useState<Chart>(chart ?? 'shores');
  const layoutText = useId();
  const pick = (map: Chart) => {
    setLast(map);
    onChange({ ...options, map });
  };
  const { name, text } = chart === null ? islandWords(players) : MAP_WORDS[chart];
  return (
    <>
      <Group name={words.expansions}>
        <Expansion
          name={words.skyfarers}
          text={words.skyfarersText}
          picture={airship}
          on={chart !== null}
          disabled={disabled}
          onSwitch={(on) => (on ? pick(last) : onChange({ ...options, map: 'none' }))}
        />
      </Group>
      <Group name={chart === null ? words.island : words.map}>
        {chart === null ? null : (
          <div className={styles.maps}>
            {CHARTS.map((map) => (
              <label key={map} className={styles.map}>
                <input
                  type="radio"
                  name="map"
                  checked={map === chart}
                  disabled={disabled}
                  onChange={() => pick(map)}
                />
                <Picture chart={map} how="first" players={count} />
                {MAP_WORDS[map].name}
              </label>
            ))}
          </div>
        )}
        <div className={styles.chosen}>
          <Picture chart={chart} how={way ?? 'first'} players={count} />
          <div>
            <h3>{name}</h3>
            <p>{text}</p>
            <strong>{words.win(goal)}</strong>
          </div>
        </div>
        {way === null ? null : (
          <fieldset className={styles.layout} aria-describedby={layoutText}>
            <legend>{words.layout}</legend>
            <div>
              {ways.map((how) => (
                <label key={how}>
                  <input
                    type="radio"
                    name="layout"
                    checked={how === way}
                    disabled={disabled}
                    onChange={() => onChange({ ...options, board: how })}
                  />
                  {layoutWords(how, chart).name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div id={layoutText} className={styles.notes}>
          {way === null ? null : <p>{layoutWords(way, chart).text}</p>}
          <LargeNote choice={choice} count={count} told={players === count} />
        </div>
      </Group>
    </>
  );
}

const islandWords = (players: number | null) => ({
  name: ISLAND.name,
  text: players === null ? ISLAND.text : isLarge(players) ? ISLAND.large : ISLAND.small,
});

/**
 * What five or six players change about the layout: when there are that many,
 * or while nobody knows yet how many there will be.
 */
function LargeNote({
  choice,
  count,
  told,
}: {
  choice: Choice;
  count: number;
  told: boolean;
}) {
  const { chart, way } = choice;
  if (chart === null) return null;
  if (way !== null && (told || !changesWhenLarge(choice, count))) return null;
  const { places, plan } = chartOf(mapFor(chart, 6));
  if (places.includes('m')) return <p>{words.mixed}</p>;
  return (
    <p>
      {/* On some maps the gardens never change, for as many as you like. */}
      {way === null && waysToLay(mapFor(chart, COUNT)).length === 0
        ? words.always
        : words.fixed}{' '}
      {plan.hidden !== undefined
        ? words.hides
        : plan.shuffled
          ? words.harbours
          : words.same}
    </p>
  );
}

function Group({ name, children }: { name: string; children: ReactNode }) {
  return (
    <fieldset className={styles.group}>
      <legend>{name}</legend>
      {children}
    </fieldset>
  );
}

function Expansion({
  name,
  text,
  picture,
  on,
  disabled,
  onSwitch,
}: {
  name: string;
  text: string;
  picture: string;
  on: boolean;
  disabled: boolean;
  onSwitch(on: boolean): void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={id}
      aria-describedby={`${id}-text`}
      disabled={disabled}
      onClick={() => onSwitch(!on)}
      className={styles.expansion}
    >
      <img src={picture} alt="" />
      <span>
        <b id={id}>{name}</b>
        <small id={`${id}-text`}>{text}</small>
      </span>
      <i />
    </button>
  );
}
