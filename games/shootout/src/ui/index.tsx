import '@fontsource/holtwood-one-sc';
import '@fontsource/old-standard-tt';
import '@fontsource/old-standard-tt/700.css';

import type { GameUi } from '@mh-tabletop/ui';

import type { Intent, ShootoutView } from '../types';
import { FocusProvider } from './Focus';
import { arrange, yourPoster } from './layout';
import { history } from './log';
import { Poster } from './Poster';
import { Result } from './Result';
import { Rules } from './Rules';
import { Score } from './Score';
import { Table } from './Table';
import { Tray } from './Tray';

/** The saloon: wanted posters around the table, and paper cards on it. */
export const shootoutUi: GameUi<ShootoutView, Intent> = {
  Provider: FocusProvider,
  Table,
  Tray,
  Player: {
    view: Poster,
    size: yourPoster,
    places: (count, stage, insets, view) =>
      arrange(count, stage, insets, { events: view.events !== null }).posters,
  },
  Result,
  Rules,
  Score,
  log: history,
};

export default shootoutUi;
