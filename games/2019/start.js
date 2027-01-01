// Where a robot can start in 2019, and the field from above in the waiting room.
import { HALF_L } from './field.js';
export const MIRROR = false; // the red side is the blue side turned half a turn
export const MIDDLE = 9; // inches: nobody starts closer to the middle line
export const START = station => ({ d: 67.5, z: (station - 2) * 45, turn: 0 });
/** More spots for players who come later. */
export const SPARE = [-60, 0, 60].map(z => ({ d: 135, z, turn: 0 }));
/** The depot with its cargo. */
export const blocked = (x, z) => Math.abs(x) > HALF_L - 47 && Math.abs(z) > 63.5 && Math.abs(z) < 90;
/** A real match starts on the HAB platform (G1). low: the lowest point under the robot. */
export const legal = (pts, k, low) => low > 0.1;
export const RULE = 'Not a legal match start: the robot must be on the HAB platform.';
/** Parts of the field on the small map: name, how strong. */
export const LOOK = [[/^HAB level 1/, 0.22], [/^HAB level 2/, 0.42], [/^HAB level 3/, 0.68], [/^depot rail/, 0.9], [/^cargo ship$/, 0.55], [/^rocket$/, 0.6], [/^rocket back/, 0.3]];
/** The cargo in the depots and the loading stations. */
export function extras(el) {
  for (const k of [-1, 1]) for (const s of [-1, 1]) { for (const [d, z] of [[6.8, 70.6], [16.8, 79.2], [26.9, 70.6], [37, 79.2]]) el('circle', { cx: k * (HALF_L - d), cy: s * z, r: 5.6, fill: '#ef7d2a' }); el('rect', { x: k * (HALF_L + 5) - 5, y: s * 135.1 - 18, width: 10, height: 36, rx: 2, fill: '#f2c318' }); }
}
