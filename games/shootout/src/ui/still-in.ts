import { deal, roles } from '../content/roles';
import type { Role, ShootoutView } from '../types';

/** The roles nobody has gone out with yet, as everyone can work them out. */
export function stillIn(view: ShootoutView): string {
  const people = Object.values(view.people);
  const dealt = Object.entries(deal).find(([n]) => Number(n) === people.length)?.[1];
  if (dealt === undefined) return '';
  return (Object.keys(roles) as Role[])
    .map((role) => {
      const gone = people.filter((person) => person.out && person.role === role).length;
      return { name: roles[role].name, left: dealt[role] - gone };
    })
    .filter(({ left }) => left > 0)
    .map(({ name, left }) => (left === 1 ? name : `${left}\u00a0×\u00a0${name}`))
    .join(', ');
}
