/**
 * The recorded sounds. The guns are from The Free Firearm Sound Library, the
 * cards, doors and iron from Kenney's Casino and RPG Audio; all CC0.
 */
export const FILES = [
  'colt',
  'revolver',
  'shotgun',
  'carbine',
  'rifle',
  'card-dealt',
  'card-down-1',
  'card-down-2',
  'latch',
  'hinge',
  'rattle',
  'door-knock-1',
  'door-knock-2',
  'door-creak',
  'creak-short',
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
