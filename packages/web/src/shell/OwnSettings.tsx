import type { GameOptions } from '@mh-tabletop/platform';
import type { GameSettings, SettingsProps } from '@mh-tabletop/ui';
import { CatchBoundary } from '@tanstack/react-router';
import { type ReactNode, Suspense, use, useEffect } from 'react';

import type { GameEntry } from '../games';

type Load = NonNullable<GameEntry['settings']>;

const loaded = new WeakMap<Load, Promise<GameSettings>>();

/** A game's settings, loaded once and shared by every render. */
function loadSettings(load: Load): Promise<GameSettings> {
  let promise = loaded.get(load);
  if (promise === undefined) {
    promise = load().then((module) => module.default);
    loaded.set(load, promise);
  }
  return promise;
}

/** The plain settings, when the game's own can't be loaded. The next page tries again. */
function Instead({ load, children }: { load: Load; children: ReactNode }) {
  useEffect(() => {
    loaded.delete(load);
  }, [load]);
  return children;
}

function Own({
  load,
  plain,
  children,
}: {
  load: Load;
  /** What shows if they can't be loaded. */
  plain: ReactNode;
  children: ReactNode;
}) {
  return (
    <CatchBoundary
      getResetKey={() => 'own'}
      errorComponent={() => <Instead load={load}>{plain}</Instead>}
    >
      <Suspense fallback={<div aria-busy="true" className="min-h-24" />}>
        {children}
      </Suspense>
    </CatchBoundary>
  );
}

/** A game's own form for what the host can choose. */
export const OwnFields = ({
  load,
  plain,
  ...props
}: SettingsProps & { load: Load; plain: ReactNode }) => (
  <Own load={load} plain={plain}>
    <LoadedFields load={load} {...props} />
  </Own>
);

function LoadedFields({ load, ...props }: SettingsProps & { load: Load }) {
  const { Fields } = use(loadSettings(load));
  return <Fields {...props} />;
}

interface SummaryProps {
  load: Load;
  options: GameOptions;
  players: number;
}

/** What was chosen in it, read out. */
export const OwnSummary = ({ plain, ...props }: SummaryProps & { plain: ReactNode }) => (
  <Own load={props.load} plain={plain}>
    <LoadedSummary {...props} />
  </Own>
);

function LoadedSummary({ load, options, players }: SummaryProps) {
  const { says } = use(loadSettings(load));
  return (
    <dl className="mb-3 flex flex-col gap-1.5">
      {says(options, players).map(([what, chosen]) => (
        <div key={what} className="flex justify-between gap-4">
          <dt className="text-ink-muted">{what}</dt>
          <dd className="text-right font-semibold">{chosen}</dd>
        </div>
      ))}
    </dl>
  );
}
