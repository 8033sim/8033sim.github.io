// The climb at the end of a match. The robot moves along a fixed path that follows from its climber: feet stay on level 1, arms stay on the platform.
// The driver holds a button and goes along this path; letting go stops. So a climb is one number, the seconds on the path, and the network sends just that.
// Inches, degrees, seconds. No graphics and no physics here. tools/climbs.py makes the paths of the archetypes, this file those of the team robots.
import { HALF_L } from './field.js';
export const HAB = [0, 3, 6, 12]; // points for level 1, 2 and 3 (manual 5.3)
const TOP = [0, 3, 9, 22], FACE = HALF_L - 48, D = Math.PI / 180, RISE = 19; // heights of the levels, and where the platforms of level 2 and 3 end

/** Where the robot and its climber are, t seconds along the path. */
export function along(climb, t) {
  const l = climb.steps, k = Math.max(1, l.findIndex(s => s.t >= t) < 0 ? l.length - 1 : l.findIndex(s => s.t >= t)), a = l[k - 1], b = l[k], f = Math.max(0, Math.min(1, (t - a.t) / Math.max(b.t - a.t, 1e-6))), mix = (p, q) => p + (q - p) * f, to = {};
  for (const j in b.to) to[j] = mix(a.to[j], b.to[j]); return { on: mix(a.on, b.on), up: mix(a.up, b.up), tilt: mix(a.tilt, b.tilt), to };
}
export const length = climb => climb.steps[climb.steps.length - 1].t;
/** The place in front of the platform: at = its edge, n = away from the wall. z: where the robot is now. */
export function spot(climb, side, z) { const k = side === 'blue' ? -1 : 1; return { at: [k * FACE, 0, climb.level === 3 ? Math.max(-6, Math.min(6, z)) : (Math.sign(z) || 1) * 44], n: [-k, 0, 0], level: 'hab' }; }
/** Middle of the robot (inches) and its heading, t seconds along the path. */
export function place(climb, side, z, t) { const k = side === 'blue' ? -1 : 1, w = along(climb, t); return { x: k * (FACE - climb.edge + w.on), y: 3 + w.up, z: spot(climb, side, z).at[2], heading: (side === 'blue' ? Math.PI : 0) - climb.face * D, tilt: w.tilt * D, k, to: w.to }; }
/** The HAB level that a robot is on by its place: p = inches, for a robot that drives. */
export function level(p, side) { const d = HALF_L + (side === 'blue' ? p.x : -p.x); if (d > 96 || d < 0 || Math.abs(p.z) > 76) return 0; return p.y > TOP[3] - 2 ? 3 : p.y > TOP[2] - 1.5 ? 2 : p.y > TOP[1] - 0.8 ? 1 : 0; }

// --- the team robots. That they climbed to level 3, and how, is known; sizes, places and times are guesses, so the climbers are only simple blocks
const steps = l => { let t = 0, at = { on: 0, up: 0, tilt: 0 }, to = {}; return l.map(([time, more, j]) => { t += time; at = { ...at, ...more }; to = { ...to, ...j }; return { t: +t.toFixed(3), ...at, to }; }); };
const bar = (body, size, at, color) => ({ body, shape: 'box', size, at, color }), slide = (joint, on = 'base') => ({ on, joint, at: [0, 0, 0], axis: [0, -1, 0], slide: true }), STEEL = '#8d979d', FOOT = '#23292d';
const edge = size => size.l / 2 + 3.75, last = size => edge(size) + size.l / 2 + 4.25;
/** Four legs: up, roll on, front legs up, roll on, rear legs up, drive on. */
export function stilts(size, color) {
  const E = edge(size), z = size.w / 2 - 1.9, f = v => ({ Front: v }), r = v => ({ Rear: v }), leg = (body, x) => [1, -1].flatMap(s => [bar(body, [2, 28, 1], [x, 16.5, s * z], color), bar(body, [2.4, 1.5, 1.4], [x, 1.75, s * z], FOOT)]);
  return { level: 3, face: 0, edge: E, rest: { Front: 0, Rear: 0 }, bodies: { front: slide('Front'), rear: slide('Rear') }, blocks: [...leg('front', 4.3), ...leg('rear', -4.3)],
    steps: steps([[0, {}, { Front: 0, Rear: 0 }], [0.15, {}, { Front: 1, Rear: 1 }], [2.1, { up: 19.9 }, { Front: 20.9, Rear: 20.9 }], [0.8, { on: E - 6 }], [0.15, { up: 19.1 }, { Front: 20.1, Rear: 20.1 }], [1.6, {}, f(0)], [0.7, { on: E + 2.6 }], [1.6, {}, r(0)], [0.9, { on: last(size) }]]) };
}
/** Two arms press on the platform, legs (or one pogo stick) push the rear up. */
export function press(size, color, one = false) {
  const E = edge(size), R = 20, x = E - 15, y = 9, wheel = 1, back = -size.l / 2 + 3, angle = up => Math.asin((RISE - up + wheel - y) / R) / D, path = [0, 1, 2, 3, 4, 5, 6].map(i => 19.1 * i / 6), a0 = angle(0), side = size.w / 2 - 2.6;
  const arms = [1, -1].flatMap(s => [bar('arms', [R, 1.5, 1], [x + R / 2, y, s * side], color), { body: 'arms', shape: 'rod', size: [wheel, 2], along: 'z', at: [x + R, y, s * side], color: FOOT }]), legs = (one ? [0] : [5, -5]).flatMap(z => [bar('legs', [one ? 2 : 1, 28, 2], [back, 16.5, z], color), bar('legs', [2, 1.5, 2.6], [back, 1.75, z], FOOT)]);
  return { level: 3, face: 0, edge: E, rest: { Arms: 80, Legs: 0 }, bodies: { arms: { on: 'base', joint: 'Arms', at: [x, y, 0], axis: [0, 0, 1] }, legs: slide('Legs') }, blocks: [...arms, ...legs],
    steps: steps([[0, {}, { Arms: 80, Legs: 0 }], [0.6, {}, { Arms: a0 }], [0.15, {}, { Legs: 1 }], ...path.slice(1).map(up => [0.42, { up }, { Arms: angle(up), Legs: up + 1 }]), [1.2, { on: E - back - 1.6 }], [1.7, {}, { Legs: 0, Arms: 80 }], [0.9, { on: last(size) }]]) };
}
/** A suction pad on top of the platform, and a carriage that pulls the robot up. It hangs beside the platform, behind itself. */
export function pull(size, color) {
  const E = edge(size), x = -size.l / 2 + 2.5, y = RISE + 2.6, far = E - 2 + 8 + x; // the pad lies with its middle 6 in behind the edge
  return { level: 3, face: 180, edge: E, hang: true, rest: { Carriage: 0, Pad: -88 }, bodies: { carriage: slide('Carriage'), pad: { on: 'carriage', joint: 'Pad', at: [x, y, 0], axis: [0, 0, 1] } },
    blocks: [...[1, -1].map(s => bar('base', [1.5, 23, 1], [x + 1.6, 14.5, s * 3.4], STEEL)), bar('carriage', [1.6, 3, 7.6], [x, y, 0], color), bar('pad', [far + 1, 1.6, 2], [x - far / 2, y, 0], color), { body: 'pad', shape: 'rod', size: [4.2, 1.6], along: 'y', at: [x - far, y - 1.8, 0], color: FOOT }],
    steps: steps([[0, {}, { Carriage: 0, Pad: -88 }], [0.8, {}, { Pad: 0 }], [0.6, {}], [3, { up: 19 }, { Carriage: 19 }]]) };
}
