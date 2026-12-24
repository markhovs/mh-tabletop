import { type Echo, noiseOf, Take } from '@mh-tabletop/ui';

import { bell, note } from './recipes';

/** The winds: how high each is, how loud, and how many times a second it comes and goes. */
const WINDS = [
  [240, 0.5, 0.043],
  [520, 0.22, 0.071],
  [1500, 0.05, 0.11],
] as const;
const LEVEL = 0.13;
/** How long it takes to come up and to go, in seconds. */
const COMES = 4;
const GOES = 0.4;
/** A chime far away, every so many ms. */
const CHIMES = { least: 9_000, most: 25_000 };
const FAR: Echo = { length: 2.8, level: 0.55, bright: 0.35, fall: 3.2 };

/** A soft wind that comes and goes, and now and then a chime. Returns what ends it. */
export function startWind(context: BaseAudioContext, out: AudioNode): () => void {
  const level = context.createGain();
  level.gain.setValueAtTime(0.0001, context.currentTime);
  level.gain.exponentialRampToValueAtTime(LEVEL, context.currentTime + COMES);
  level.connect(out);
  const all = WINDS.flatMap(([hz, loud, slow]) => {
    const air = context.createBufferSource();
    air.buffer = noiseOf(context);
    air.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.7;
    band.frequency.value = hz;
    const gain = context.createGain();
    gain.gain.value = loud;
    const sway = context.createOscillator();
    sway.frequency.value = slow;
    const depth = context.createGain();
    depth.gain.value = loud * 0.6;
    sway.connect(depth).connect(gain.gain);
    air.connect(band).connect(gain).connect(level);
    return [air, sway];
  });
  for (const source of all) source.start();

  let timer: ReturnType<typeof setTimeout>;
  const chime = () => {
    const wait = CHIMES.least + Math.random() * (CHIMES.most - CHIMES.least);
    timer = setTimeout(() => {
      if (context.state === 'running') {
        const take = new Take(
          { context, out, file: () => null },
          context.currentTime + 0.05,
          FAR,
        );
        const first = 5 + Math.floor(Math.random() * 6);
        for (let i = 0; i <= Math.floor(Math.random() * 3); i++)
          bell(take, note(first + i), i * 0.35, 0.018, 2.8);
      }
      chime();
    }, wait);
  };
  chime();

  return () => {
    clearTimeout(timer);
    const now = context.currentTime;
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(0, now, GOES / 4);
    for (const source of all) source.stop(now + GOES);
    const [first] = all;
    if (first !== undefined) first.onended = () => level.disconnect();
  };
}
