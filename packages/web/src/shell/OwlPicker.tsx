import { freeOwl, type Owl as OwlParts, randomOwl } from '@mh-tabletop/platform';
import { Button, Owl } from '@mh-tabletop/ui';

import { localSeatStore } from '../room/seats';

/** The owl to begin with: the one from last time on this device, else any, in a colour none of `taken` has. */
export function owlToStart(taken: readonly OwlParts[] = []): OwlParts {
  return freeOwl(localSeatStore(localStorage).lastOwl() ?? randomOwl(Math.random), taken);
}

/** Someone's own owl, and a way to deal another until they like it. */
export function OwlPicker({
  owl,
  onChange,
}: {
  owl: OwlParts;
  onChange(owl: OwlParts): void;
}) {
  return (
    <div className="flex items-center gap-4">
      <span
        role="img"
        aria-label="Your owl"
        className="grid size-16 shrink-0 place-items-center rounded-full bg-black/20"
      >
        <Owl owl={owl} className="size-[90%]" />
      </span>
      <Button variant="quiet" onClick={() => onChange(randomOwl(Math.random))}>
        Shuffle your owl
      </Button>
    </div>
  );
}
