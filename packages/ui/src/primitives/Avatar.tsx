export interface AvatarProps {
  seatId: string;
  name: string;
  /** It is this seat's move. */
  active?: boolean;
  away?: boolean;
  host?: boolean;
}

/** A stable hue for a seat, so a player keeps their colour all game. */
export function avatarHue(seatId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seatId.length; i++) {
    hash ^= seatId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 360;
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/u);
  const letters =
    words.length > 1
      ? [...(words[0] ?? '')].slice(0, 1).concat([...(words[1] ?? '')].slice(0, 1))
      : [...(words[0] ?? '')].slice(0, 2);
  return letters.join('').toUpperCase();
}

/** A player's initials on their colour, glowing when it is their move. */
export function Avatar({
  seatId,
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
        style={{ backgroundColor: `hsl(${avatarHue(seatId)} 55% 74%)` }}
        className={[
          'relative grid size-[calc(var(--og-step)*11)] shrink-0 place-items-center rounded-full text-[calc(var(--og-step)*3.5)] font-bold text-[#1b1b1f]',
          'shadow-[0_4px_10px_rgb(0_0_0/0.4)] transition-[box-shadow,opacity]',
          active ? 'ring-[3px] ring-accent shadow-[0_0_18px_var(--og-accent)]' : '',
          away ? 'opacity-45 grayscale' : '',
        ].join(' ')}
      >
        {initials(name)}
      </span>
      {host ? (
        <span aria-hidden="true" className="absolute -top-1 -right-1 text-xs text-accent">
          ★
        </span>
      ) : null}
    </span>
  );
}
