/** Whose poster or cards lie at a place in the window, if anyone's. */
export function playerAt({ x, y }: { x: number; y: number }): string | null {
  for (const element of document.elementsFromPoint(x, y)) {
    const player = element.getAttribute('data-player');
    if (player !== null) return player;
  }
  return null;
}
