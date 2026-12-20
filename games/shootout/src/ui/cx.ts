/** Class names, without those that are missing. */
export const cx = (...names: (string | false | undefined)[]) =>
  names.filter(Boolean).join(' ');
