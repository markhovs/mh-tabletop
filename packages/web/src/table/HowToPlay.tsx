import type { GameOptions } from '@mh-tabletop/platform';
import { Button, Sheet } from '@mh-tabletop/ui';
import { themeStyle } from '@mh-tabletop/ui/theme';
import { CatchBoundary } from '@tanstack/react-router';
import { Suspense, use, useState, useSyncExternalStore } from 'react';

import type { GameEntry } from '../games';
import { loadUi } from './game-ui';

const wide = matchMedia('(min-width: 640px)');
const onWide = (changed: () => void) => {
  wide.addEventListener('change', changed);
  return () => wide.removeEventListener('change', changed);
};

interface Props {
  entry: GameEntry;
  options: GameOptions;
  /** How many are here so far. */
  players: number;
}

/** The game's rules, to read while everyone gathers. They come with the game's table, once it has loaded. */
export const HowToPlay = (props: Props) => (
  <CatchBoundary getResetKey={() => props.entry.id} errorComponent={() => null}>
    <Suspense fallback={null}>
      <Loaded {...props} />
    </Suspense>
  </CatchBoundary>
);

function Loaded({ entry, options, players }: Props) {
  const { Rules } = use(loadUi(entry));
  const [open, setOpen] = useState(false);
  const isWide = useSyncExternalStore(onWide, () => wide.matches);
  if (Rules === undefined) return null;
  return (
    <>
      <Button variant="quiet" className="shrink-0" onClick={() => setOpen(true)}>
        How to play
      </Button>
      <div style={themeStyle(entry.theme)} className="contents">
        <Sheet
          open={open}
          onClose={() => setOpen(false)}
          title="How to play"
          side={isWide ? 'right' : 'bottom'}
        >
          <Rules options={options} players={players} />
        </Sheet>
      </div>
    </>
  );
}
