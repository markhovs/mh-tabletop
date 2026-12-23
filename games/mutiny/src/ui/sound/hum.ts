import { noiseOf } from '@mh-tabletop/ui';

/** Low notes of the engines, and how loud each is. */
const NOTES = [
  [48, 1],
  [72.3, 0.45],
  [96.4, 0.25],
] as const;
const LEVEL = 0.05;
/** How long it takes to come up and to go, in seconds. */
const COMES = 4;
const GOES = 0.4;

/** The hum of the station: engines under a floor, and air. Returns what ends it. */
export function startHum(context: BaseAudioContext, out: AudioNode): () => void {
  const level = context.createGain();
  level.gain.setValueAtTime(0.0001, context.currentTime);
  level.gain.exponentialRampToValueAtTime(LEVEL, context.currentTime + COMES);
  level.connect(out);
  const engines = NOTES.map(([hz, loud]) => {
    const note = context.createOscillator();
    const gain = context.createGain();
    note.frequency.value = hz;
    gain.gain.value = loud;
    note.connect(gain).connect(level);
    return note;
  });
  const air = context.createBufferSource();
  air.buffer = noiseOf(context);
  air.loop = true;
  const low = context.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 210;
  air.connect(low).connect(level);
  const all = [...engines, air];
  for (const source of all) source.start();
  return () => {
    const now = context.currentTime;
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(0, now, GOES / 4);
    for (const source of all) source.stop(now + GOES);
    air.onended = () => level.disconnect();
  };
}
