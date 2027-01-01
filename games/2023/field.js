// The 2023 field: collision shapes, tape, and the places that count. The picture comes from the field CAD (data/field.json).
// Axes: x along the field (blue wall at -x, red wall at +x), y up, z across. Inches here, the physics changes them to meters.
// Sizes: sections 5.1 to 5.7 of the 2023 game manual, and slices through the field CAD. Red = blue with x -> -x and the same z.
export const IN = 0.0254;
export const HALF_L = 325.61, HALF_W = 157.8; // inside faces of the alliance walls and of the guardrails in the CAD (manual: 325.625, 157.75)

const box = (x0, x1, y0, y1, z0, z1, name) => ({ kind: 'box', x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), name, solid: true });
const hull = (points, name) => ({ kind: 'hull', points, name, solid: true });
const slab = (side, z0, z1, name) => hull(side.flatMap(([x, y]) => [[x, y, z0], [x, y, z1]]), name);     // a side view [x, y], pulled along z
const across = (end, x0, x1, name) => hull(end.flatMap(([z, y]) => [[x0, y, z], [x1, y, z]]), name);      // an end view [z, y], pulled along x
const tape = (from, to, color, wide = 2) => ({ kind: 'tape', from, to, color, wide });
const SIDES = [['blue', -1], ['red', 1]];

// --- the grids. Everything here is for blue, at x < 0
const FRONT = -271.36;                                                                                    // front face of the grids
const COLS = [-42, -16.39, 5.61, 27.61, 49.61, 71.61, 93.61, 115.61, 141.22];                              // middle of the 9 hybrid nodes
const POLES = { 0: -38.39, 2: 5.61, 3: 27.61, 5: 71.61, 6: 93.61, 8: 137.61 }, CUBES = [1, 4, 7];          // the outer poles do not stand in the middle of their hybrid node
const RAILS = [-56.66, -27.36, -5.36, 16.64, 38.64, 60.64, 82.64, 104.64, 126.64, 155.89];                 // middle of the dividers, 3.5 wide, 5 high
const SIDE = -58.48;                                                                                      // plane of the barrier: here the community ends and the loading zone starts
const GATE = 9.125;                                                                                       // half width of a cube node

function grids() {
  const out = [], w = -HALF_L;
  for (const z of RAILS) out.push(box(w, FRONT, 0, 5.1, z - 1.75, z + 1.75, 'grid divider'));
  out.push(slab([[w, 0], [-320.4, 0], [-320.4, 32.2], [w, 35.8]], SIDE, HALF_W, 'grid back'));
  // the plates below the cone nodes, 35 degrees
  for (const [a, b] of [[SIDE, -25.7], [-7.1, 40.3], [58.9, 106.3], [124.9, HALF_W]]) out.push(slab([[-287.4, 0], [-287.4, 1.15], [-293, 5.05], [-320.4, 24.2], [-320.4, 0]], a, b, 'grid'));
  for (const c of CUBES) {
    const z = COLS[c], a = z - GATE, b = z + GATE;
    out.push(box(-302.85, -285.4, 0, 20.5, a, b, 'cube shelf'), box(-320.4, -302.85, 0, 32.5, a, b, 'cube shelf'));
    out.push(box(-285.65, -285.4, 20.5, 23.5, a, b, 'cube node wall'), box(-303, -302.75, 20.5, 35.5, a, b, 'cube node wall')); // the wall behind the high shelf is the grid back
    for (const s of [-1, 1]) out.push(box(-302.75, -285.4, 5.1, 23.5, z + s * GATE, z + s * (GATE + 0.25), 'cube node wall'), box(w, -302.75, 5.1, 35.5, z + s * GATE, z + s * (GATE + 0.25), 'cube node wall'));
  }
  for (const z of Object.values(POLES)) {
    for (const [x, y] of [[FRONT - 22.75, 34], [FRONT - 39.75, 46]]) out.push(box(x - 0.74, x + 0.74, 0, y, z - 0.74, z + 0.74, 'pole')); // same area as the round pipe of 1.66
    out.push(slab([[-310.2, 17], [-310.2, 28.9], [-294.9, 18.4], [-294.9, 6.9]], z - 0.25, z + 0.25, 'grid fin'));
  }
  out.push(box(w, FRONT, 0, 48.3, SIDE - 0.25, SIDE, 'grid side'));
  return out;
}

// --- the substations at the blue end. They belong to red
const LIP = 27.1, CHUTE = 234.47, SHELF = 37.25, DEEP = 311.7; // lower edge and middle of the opening of the single substation, top of the shelves, front of the double substation
function loading() {
  const out = [], w = -HALF_L, back = -187.8, g = -161.05, x0 = -CHUTE - 11.5, x1 = -CHUTE + 11.5;
  // double substation: closed up to the top of the shelves. In the CAD there are pipes 15 apart, a robot does not fit between them
  out.push(box(w, -DEEP, 0, SHELF, -HALF_W, SIDE - 0.25, 'double substation'), box(w - 8, w, 0, 78, -161, SIDE - 0.25, 'double substation'), box(w, -311.55, SHELF, 52.85, -122.94, -92.94, 'double substation'));
  // single substation: a wall behind the guardrail, with a chute of 35 degrees
  out.push(box(w, x0, 0, 81.5, back, g, 'single substation'), box(x1, -221, 0, 81.5, back, g, 'single substation'));
  out.push(across([[g, 0], [g, LIP], [-187.5, 45.5], [-187.5, 0]], x0, x1, 'single substation'), across([[g, 45.2], [g, 81.5], [-178.8, 81.5], [-178.8, 57.4]], x0, x1, 'single substation'));
  out.push(across([[g, 18.2], [g, 26.1], [-156.3, 18.35], [-156.4, 18.2]], -307.4, -221.4, 'single substation'));
  return out;
}

const STAGE = [-22.39, 25.61, 73.61, 121.61];
/** The blue half. */
function half() {
  const w = -HALF_L, c = -172.61, blue = grids(), red = loading();
  blue.push(box(w - 8, w, 0, 78, SIDE - 0.25, 161, 'alliance wall'));
  blue.push(hull([[-8, 0], [-7, 0.31], [7, 0.31], [8, 0]].flatMap(([z, y]) => [[-281.36, y, SIDE + z], [-193.36, y, SIDE + z]]), 'barrier base'), box(-271.36, -193.36, 0, 12.3, SIDE - 0.25, SIDE + 0.25, 'barrier'));
  blue.push(hull([[-3.5, 0], [-2.7, 0.875], [2.7, 0.875], [3.5, 0]].flatMap(([x, y]) => [[c + x, y, 98.45], [c + x, y, HALF_W]]), 'cable protector'), box(c - 3, c + 3, 0, 20.75, 155.13, 161, 'cable protector'));
  blue.push(tape([FRONT + 1, SIDE], [FRONT + 1, HALF_W], 'team'));
  blue.push(tape([-194.36, -50.7], [-194.36, 1.16], 'team'), tape([-195.36, 0.16], [-132.49, 0.16], 'team'), tape([-133.49, -0.84], [-133.49, HALF_W], 'team'));
  red.push(tape([-194.36, -66.8], [-194.36, -109.32], 'team'), tape([-195.36, -108.32], [-61.36, -108.32], 'team'), tape([-62.36, -107.32], [-62.36, -HALF_W], 'team'));
  for (const z of STAGE) blue.push(tape([-49.36, z], [-45.36, z], 'black'), tape([-47.36, z - 2], [-47.36, z + 2], 'black'));
  return [...blue.map(p => ({ ...p, side: 'blue' })), ...red.map(p => ({ ...p, side: 'red' }))];
}
const flip = ([x, z]) => [-x, z], other = { blue: 'red', red: 'blue' };
const mirrored = p => ({ ...p, side: other[p.side], ...(p.kind === 'box' ? { x0: -p.x1, x1: -p.x0 } : p.kind === 'hull' ? { points: p.points.map(([x, y, z]) => [-x, y, z]) } : { from: flip(p.from), to: flip(p.to) }) });

/** All things that stand still. The charge stations move: see STATIONS. */
export function fieldPieces() {
  const blue = half(), out = [...blue, ...blue.map(mirrored)];
  for (const s of [-1, 1]) out.push(box(-HALF_L - 8, HALF_L + 8, 0, 20, s * HALF_W, s * (HALF_W + 3.2), 'guardrail'));
  out.push(tape([0, -HALF_W], [0, HALF_W], 'white'));
  return out;
}

/** 54 nodes. Cone: top of the pole. Cube: middle of the shelf. Hybrid: middle of the spot on the carpet (below a cube node it is 2 in less deep). half: what is free (cone: radius of the pole). */
export const NODES = SIDES.flatMap(([side, k]) => [0, 1, 2].flatMap(row => COLS.map((z, col) => {
  const cube = CUBES.includes(col), kind = row === 0 ? 'hybrid' : cube ? 'cube' : 'cone', i = (side === 'red' ? 27 : 0) + row * 9 + col;
  const d = row === 0 ? cube ? 7 : 8 : cube ? [22.75, 40.25][row - 1] : [22.75, 39.75][row - 1], y = row === 0 ? 0 : cube ? [20.5, 32.5][row - 1] : [34, 46][row - 1]; // d: from the front face of the grid
  return { i, side, row, col, grid: Math.floor(col / 3), kind, at: [k * (d - FRONT), y, kind === 'cone' ? POLES[col] : z], n: [-k, 0, 0], half: kind === 'hybrid' ? [d, col % 8 ? 9.25 : 12.875] : kind === 'cube' ? [8.5, GATE] : [0.83, 0.83] };
})));

/** The sliding shelves of the double substations, all the way out (game.js stops them earlier, so that a robot fits beside the guardrail). in: z of the middle when the human player has the shelf in the portal. Blue takes pieces at the red end. */
export const SHELVES = SIDES.flatMap(([side, k], s) => [[-147.93, -115.81], [-67.81, -99.93]].map(([z, home], n) => ({ i: s * 2 + n, side, at: [-k * 318.75, SHELF, z], in: home, n: [k, 0, 0], half: [6.5, 7] })));
/** The openings of the single substations. slope: degrees, the floor of the chute. */
export const CHUTES = SIDES.map(([side, k], i) => ({ i, side, at: [-k * CHUTE, LIP, -161], n: [0, 0, 1], half: 11.375, tall: 18, slope: 34.8 }));
export const MARKS = SIDES.flatMap(([side, k], s) => STAGE.map((z, n) => ({ i: s * 4 + n, side, at: [k * 47.36, 0, z] })));
/** Charge stations. Level, the deck lies on two hinge lines at x = +-pivot[0]. When one edge goes up, the deck turns about the line on the OTHER side, so the weight of the deck brings it back to level.
 *  Places [x, y] are from the middle of the station on the carpet, in the level state. */
export const STATIONS = SIDES.map(([side, k]) => ({
  side, at: [k * 172.61, 0, 49.78], half: [24, 48], top: 9.125, most: 15, level: 2.5,
  pivot: [2.66, 6.57], thick: 2.1,                 // thick: deck with its frame
  ramp: 15.125, hinge: [24.26, 8.73], foot: [37.1, 0.23], toe: 38.06, // the ramp goes from hinge (on the deck) to foot (slides on the carpet). toe: end of the floor plate
  angles: { level: 34.25, low: 11, high: 71.5 }, highest: 16, // ramp angles, and the highest edge of the deck at 15 degrees. At 71.5 the end of the ramp hangs about 1.3 above the carpet
  guard: { z: [48.38, 48.63], side: [[-26, 0], [-26, 2.7], [-3.6, 8.69], [3.6, 8.69], [26, 2.7], [26, 0]] }, // plates at both short ends (z = +-), they stand still
}));
/** Where the three driver stations are: middle and width of one. substation: the double substation beside them, from z to z. area: the alliance area, taped on the floor. */
export const WALL = { mid: 47.94, wide: 72, substation: [-155.94, -60.2], area: { mid: 60, wide: 240 } };

/** Is this place in the zone? Inches. The zones include their tape (manual 5.2). */
export const inside = (zone, side, x, z) => {
  const d = HALF_L + (side === 'blue' ? 1 : -1) * (zone === 'community' ? x : -x); // from the wall at this end
  if (d < 0 || Math.abs(z) > HALF_W) return false;
  return zone === 'community' ? z >= SIDE && d <= (z >= -0.84 ? 193.12 : 132.25) : z <= SIDE && d <= (z <= -107.32 ? 264.25 : 132.25);
};
