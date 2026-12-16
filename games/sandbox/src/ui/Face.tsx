import { cardValue } from '../rules';

/** A face for a sandbox card: just its value, set large. */
export function Face({ card }: { card: string }) {
  return <span aria-hidden="true">{cardValue(card)}</span>;
}
