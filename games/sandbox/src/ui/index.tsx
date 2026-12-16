import type { GameUi, LogEntry } from '@mh-tabletop/ui';

import { cardValue } from '../rules';
import type { SandboxIntent, SandboxView } from '../types';
import { Result } from './Result';
import { Seat } from './Seat';
import { Table } from './Table';
import { Tray } from './Tray';

/** The sandbox's table: plain art, but every platform feature in use. */
export const sandboxUi: GameUi<SandboxView, SandboxIntent> = {
  Table,
  Tray,
  Seat,
  Result,
  log: (view) =>
    view.log.map(
      (entry): LogEntry => ({
        id: String(entry.move),
        seatId: entry.seatId,
        text: entry.card === null ? 'passed' : `played a ${cardValue(entry.card)}`,
      }),
    ),
};

export default sandboxUi;
