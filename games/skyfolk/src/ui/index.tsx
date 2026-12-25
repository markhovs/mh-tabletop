import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';

import '../title.css';

import type { GameUi, StageSize } from '@mh-tabletop/ui';

import type { SkyfolkIntent, SkyfolkView } from '../types';
import { Seat } from './Banner';
import { endingTime } from './finale';
import { bannersAt, shapeOf } from './layout';
import { history } from './log';
import { PlayingProvider } from './Playing';
import { Result } from './Result';
import { Rules } from './Rules';
import { playTime } from './staging';
import { Table } from './Table';
import { Tray } from './Tray';

/** You, beside your goods: your owl and a word, in a row where there is little height. */
const you = (stage: StageSize) =>
  shapeOf(stage) === 'large' ? { width: 72, height: 84 } : { width: 84, height: 36 };

/** A floating island, and everyone who settles there. */
export const skyfolkUi: GameUi<SkyfolkView, SkyfolkIntent> = {
  Provider: PlayingProvider,
  Table,
  Tray,
  Player: {
    view: Seat,
    size: you,
    // Your own banner is the first of them; the table hangs it there.
    places: (count, stage, insets, view) =>
      view.you === null
        ? bannersAt(count, stage, insets)
        : bannersAt(count + 1, stage, insets).slice(1),
  },
  Result,
  Rules,
  playTime,
  endingTime,
  resultAside: true,
  log: history,
};

export default skyfolkUi;
