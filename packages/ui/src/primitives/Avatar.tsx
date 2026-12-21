import type { Owl as OwlParts } from '@mh-tabletop/platform';

import { Owl } from './Owl';

export interface AvatarProps {
  owl: OwlParts;
  name: string;
  /** It is this seat's move. */
  active?: boolean;
  away?: boolean;
  host?: boolean;
}

/** A player's owl, glowing when it is their move. */
export function Avatar({
  owl,
  name,
  active = false,
  away = false,
  host = false,
}: AvatarProps) {
  const description = [name, active && 'playing now', away && 'away', host && 'host']
    .filter(Boolean)
    .join(', ');
  return (
    <span className="relative inline-grid shrink-0">
      <span
        role="img"
        aria-label={description}
        className={[
          'relative grid size-[calc(var(--og-step)*11)] shrink-0 place-items-center rounded-full bg-black/20',
          'shadow-[0_4px_10px_rgb(0_0_0/0.4)] transition-[box-shadow,opacity]',
          active ? 'ring-[3px] ring-accent shadow-[0_0_18px_var(--og-accent)]' : '',
          away ? 'opacity-45 grayscale' : '',
        ].join(' ')}
      >
        <Owl owl={owl} className="size-[90%]" />
      </span>
      {host ? (
        <span aria-hidden="true" className="absolute -top-1 -right-1 text-xs text-accent">
          ★
        </span>
      ) : null}
    </span>
  );
}
