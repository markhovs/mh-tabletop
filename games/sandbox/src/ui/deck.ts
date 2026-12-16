/** The deck on the table, so the hand can find where its cards are dealt from. */
export const DECK_ID = 'sandbox-deck';

/** The middle of the deck, in px from the top left of the window. */
export function deckPoint(): { x: number; y: number } | null {
  const box = document.getElementById(DECK_ID)?.getBoundingClientRect();
  return box === undefined
    ? null
    : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
