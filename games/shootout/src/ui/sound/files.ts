/**
 * The recorded sounds. The guns are from The Free Firearm Sound Library, the
 * rest from Kenney's Casino, RPG and Impact Sounds; all CC0.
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
  'cloth-1',
  'cloth-2',
  'cloth-3',
  'cloth-belt',
  'belt-1',
  'belt-2',
  'book-shut',
  'book-open',
  'book-down',
  'page-1',
  'page-2',
  'creak-1',
  'creak-2',
  'door-shut',
  'door-open',
  'leather-drop',
  'leather-case',
  'steel-slide',
  'hoof-1',
  'hoof-2',
  'hoof-3',
  'step',
  'boot-1',
  'boot-2',
  'boot-3',
  'coins-1',
  'coins-2',
  'slice',
  'click',
  'iron-latch',
  'pot',
  'shake',
  'card-slide-1',
  'card-slide-2',
  'card-slide-3',
  'card-shuffle',
  'rifle-sharp',
  'rifle-old',
  'pistol-heavy',
  'pistol-small',
  'pistol-light',
  'scattergun',
  'burst',
  'punch-heavy-1',
  'punch-heavy-2',
  'punch-quick-1',
  'punch-quick-2',
  'plank-1',
  'plank-2',
  'glass-thick-1',
  'glass-thick-2',
  'glass-1',
  'glass-2',
  'glass-thin-1',
  'glass-thin-2',
  'wood-heavy',
  'wood-medium',
  'wood-light',
  'soft',
  'iron-plate',
  'metal-light',
  'metal-heavy',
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
