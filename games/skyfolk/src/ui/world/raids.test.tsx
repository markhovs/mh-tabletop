import { Mesh, MeshBasicMaterial } from 'three';
import { expect, it } from 'vitest';

import { skyfolk } from '../../rules';
import { makeMaterials } from './materials';
import { Raids } from './raids';

const { board, prowler } = skyfolk.create(['p1', 'p2', 'p3'], 'raids', { map: 'roost' });

/** The arrows of the fleet's way that are seen. */
const arrows = ({ group }: Raids) =>
  group.children.filter(
    (part) =>
      part.visible && part instanceof Mesh && part.material instanceof MeshBasicMaterial,
  );

it('shows the way of the fleet only while there is one', () => {
  const raids = new Raids(
    makeMaterials({ time: { value: 0 }, dusk: { value: 0 }, sunk: { value: 0 } }),
    board,
  );
  // Whoever comes once every home is free sees none.
  expect(arrows(raids)).toHaveLength(0);
  raids.prowl(null, prowler ?? -1)(1);
  expect(arrows(raids).length).toBeGreaterThan(10);
  raids.prowl(prowler ?? -1, null)(1);
  expect(arrows(raids)).toHaveLength(0);
  raids.dispose();
});
