import '@fontsource/michroma/400.css';
import '@fontsource-variable/saira/wght.css';

import type { GameUi, StageSize } from '@mh-tabletop/ui';

import type { MutinyIntent, MutinyView } from '../types';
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

/** You, beside your crew: your owl and a word, in a row where there is little height. */
const you = ({ width, height }: StageSize) =>
  width < 640 || height < 480 ? { width: 84, height: 36 } : { width: 72, height: 84 };

/** The bridge of a station without a commander, and everyone who wants it. */
export const mutinyUi: GameUi<MutinyView, MutinyIntent> = {
  Provider: PlayingProvider,
  Table,
  Tray,
  Player: {
    view: Seat,
    size: you,
    places: (count, stage, insets) => arrange(count, stage, insets).seats,
  },
  Result,
  Rules,
  Score,
  playTime,
  endingTime,
  log: history,
};

export default mutinyUi;
