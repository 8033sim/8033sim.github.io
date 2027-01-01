// Where a robot can start in 2023, and the field from above in the waiting room.
import { HALF_L, MARKS, NODES, STATIONS, inside } from './field.js';
export const MIRROR = true; // the red side is the blue side in a mirror: the same z
export const MIDDLE = 2; // inches: nobody starts closer to the middle line
const MIDS = [-16.39, 49.61, 115.61]; // the middle of each grid
/** In front of the grid that the drivers of this station see, looking at it. */
export const START = (station, side) => ({ d: 76, z: MIDS[side === 'red' ? 3 - station : station - 1], turn: 180 });
/** More spots for players who come later. */
export const SPARE = [16.6, 82.6].map(z => ({ d: 76, z, turn: 180 })).concat([{ d: 155, z: 130, turn: 0 }, { d: 102, z: -35, turn: 180 }]);
/** Nobody starts on a charge station or over a barrier, which is thinner than the steps of fits(). */
export const blocked = (x, z) => Math.abs(z + 58.48) < 3.5 && Math.abs(x) > 193 || STATIONS.some(s => Math.abs(x - s.at[0]) < s.toe + 0.5 && Math.abs(z - s.at[2]) < s.half[1] + 1);
/** The bumpers are fully in the own community (6.1.2). */
export const legal = (pts, k) => pts.every(([x, z]) => inside('community', k > 0 ? 'blue' : 'red', x, z));
export const RULE = 'Not a legal match start: the bumpers must be in the own community.';
/** Parts of the field on the small map: name, how strong, and a color if it is not the one of the alliance. */
export const LOOK = [[/^cube shelf/, 0.45], [/^grid divider/, 0.7], [/^grid$/, 0.3], [/^grid side/, 0.9], [/^barrier$/, 1], [/^double substation/, 0.3], [/^cable protector/, 0.5, '#6f8589']];
/** Nodes, charge stations and staging marks. */
export function extras(el) {
  for (const s of STATIONS) { const c = s.side === 'blue' ? '#4688f4' : '#f04e4c', [x, , z] = s.at, [a, b] = s.half; el('rect', { x: x - s.toe, y: z - b, width: 2 * s.toe, height: 2 * b, fill: c, opacity: 0.22 }); el('rect', { x: x - a, y: z - b, width: 2 * a, height: 2 * b, fill: c, opacity: 0.4 }); }
  for (const n of NODES) if (n.kind === 'cone') el('circle', { cx: n.at[0], cy: n.at[2], r: 3, fill: '#f5c518' }); else if (n.kind === 'cube') el('rect', { x: n.at[0] - 4, y: n.at[2] - 4, width: 8, height: 8, rx: 2, fill: '#9a5cf0' });
  for (const m of MARKS) el('circle', { cx: m.at[0], cy: m.at[2], r: 3.4, fill: 'none', stroke: '#9fb2b6', 'stroke-width': 1.4 });
}
