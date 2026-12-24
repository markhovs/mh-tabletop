const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
  ],
  5: [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [0, 0],
  ],
  6: [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, 0],
    [1, 0],
  ],
};

/** A die as it lies, seen from above. */
export const Die = ({ value }: { value: number }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24">
    <rect x="1" y="1" width="22" height="22" rx="6" fill="#fbf0dc" />
    {PIPS[value]?.map(([x, y]) => (
      <circle
        key={`${x},${y}`}
        cx={12 + x * 6}
        cy={12 + y * 6}
        r={value === 1 ? 3.4 : 2.3}
        fill={value === 1 ? '#d8432c' : '#3b2f6b'}
      />
    ))}
  </svg>
);
