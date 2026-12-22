import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { events } from '../content/events';
import { roles } from '../content/roles';

/** The address of every picture in this folder, by its file. */
const files = import.meta.glob<string>('./**/*.{svg,png,webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** A picture by its name, whatever kind of file it is. */
export function findPicture(from: Record<string, string>, name: string): string {
  const found = Object.keys(from).filter((file) => file.startsWith(`./${name}.`));
  const [file] = found;
  const picture = file === undefined ? undefined : from[file];
  if (picture === undefined) throw new Error(`no picture for art/${name}`);
  if (found.length > 1) throw new Error(`two pictures for art/${name}`);
  return picture;
}

/** One picture from `folder` for each entry of `content`, named after it. */
function picturesOf<K extends string>(folder: string, content: Record<K, unknown>) {
  const ids = Object.keys(content) as K[];
  return Object.fromEntries(
    ids.map((id) => [id, findPicture(files, `${folder}/${id}`)]),
  ) as Record<K, string>;
}

export const cardArt = picturesOf('cards', cards);
export const characterArt = picturesOf('characters', characters);
export const roleArt = picturesOf('roles', roles);
export const eventArt = picturesOf('events', events);

/** The back of every card. */
export const back = findPicture(files, 'back');

/** The saloon, for wide screens and for upright phones. */
export const room = {
  wide: findPicture(files, 'room/wide'),
  tall: findPicture(files, 'room/tall'),
};
