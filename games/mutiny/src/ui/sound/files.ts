/** The recorded sounds, from Kenney's Casino, RPG and Impact Sounds; all CC0. */
export const FILES = [
  'card',
  'click',
  'glass',
  'latch',
  'metal-1',
  'metal-2',
  'plate',
] as const;

export type FileName = (typeof FILES)[number];

/** Never inlined: the page may only fetch from its own address. */
const urls = import.meta.glob<string>('./files/*.mp3', {
  eager: true,
  query: '?no-inline',
  import: 'default',
});

function urlOf(name: FileName): string {
  const url = urls[`./files/${name}.mp3`];
  if (url === undefined) throw new Error(`no sound for ${name}`);
  return url;
}

/** Where each recording is fetched from. */
export const soundFiles = Object.fromEntries(
  FILES.map((name) => [name, urlOf(name)]),
) as Record<FileName, string>;
