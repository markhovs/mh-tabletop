import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/metamorphous/400.css';

import type { GameUi, StageSize } from '@mh-tabletop/ui';

import type { TempleIntent, TempleView } from '../types';
import { arrange } from './layout';
import { history } from './log';
import { PlayingProvider } from './Playing';
import { Result } from './Result';
import { Rules } from './Rules';
import { Score } from './Score';
import { Seat } from './Seat';
import { endingTime, playTime } from './staging';
import { Table } from './Table';
import { Tray } from './Tray';

/** Your own portrait. It stands in the frame, so it goes by the screen's size alone. */
function yourPortrait({ width, unit, piece }: StageSize) {
  if (width < 640) return { width: 138, height: 44 };
  const wide = Math.round(unit * (piece < 1 ? 3.4 : 4.9));
  return { width: wide, height: Math.round(wide * 1.4) };
}

/** An old temple at night: everyone around the altar, with their chambers in front of them. */
export const templeUi: GameUi<TempleView, TempleIntent> = {
  Provider: PlayingProvider,
  Table,
  Tray,
  Player: {
    view: Seat,
    size: yourPortrait,
    places: (count, stage, insets) => arrange(count, stage, insets).seats,
  },
  Result,
  Rules,
  Score,
  playTime,
  endingTime,
  log: history,
};

export default templeUi;
