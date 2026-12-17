/** A short vibration, on devices that can. */
export const buzz = (ms: number) => {
  if ('vibrate' in navigator) navigator.vibrate(ms);
};
