// The poses of the 2023 robots: what they are called, and the goal of each one. src/rig.js gives them to everybody.
export const NAMES = {
  stow: 'Stowed', carryCone: 'Stowed with a cone', carryCube: 'Stowed with a cube',
  floorCone: 'Cone from the floor', tipCone: 'Lying cone from the floor', floorCube: 'Cube from the floor',
  shelfCone: 'Cone from the shelf', shelfCube: 'Cube from the shelf', chuteCone: 'Cone from the chute', chuteCube: 'Cube from the chute',
  lowCone: 'Cone low', midCone: 'Cone middle', highCone: 'Cone high', lowCube: 'Cube low', midCube: 'Cube middle', highCube: 'Cube high',
  feedCone: 'Handing over a cone', feedCube: 'Handing over a cube', forks: 'Forks down',
};
/** Scoring poses: the row of the grid (0 low, 1 middle, 2 high) and the piece. The others: where the piece comes from. */
export const AIMS = {
  lowCone: { row: 0, piece: 'cone' }, midCone: { row: 1, piece: 'cone' }, highCone: { row: 2, piece: 'cone' },
  lowCube: { row: 0, piece: 'cube' }, midCube: { row: 1, piece: 'cube' }, highCube: { row: 2, piece: 'cube' },
  shelfCone: 'shelf', shelfCube: 'shelf', chuteCone: 'chute', chuteCube: 'chute',
};
