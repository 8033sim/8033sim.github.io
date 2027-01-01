import { NAMES, AIMS } from '../../src/rig.js';
import { BOTS } from './bots/index.js';
import { stilts, press, pull } from './climb.js';
// The robots. One entry has everything that differs: frame, drive, joints, poses, how it takes and places game pieces, and its block model.
// Inches, degrees, seconds. "pub" lists what comes from the team itself (binder, released CAD or robot code). All other numbers are guesses.
// Joints: [speed, acceleration, low, high]. A pose: lift, tilt of the tool against the floor, out = speed of the ball (m/s).
// Tools: the wrist sits at base = [forward, up] on the lift. hold and panel = [forward, up, turn] from the wrist, along the tool.
const poses = list => Object.fromEntries(Object.entries(list).map(([k, [lift, tilt, out, more]]) => [k, { name: NAMES[k], lift, arm: 0, tilt, out: out ?? undefined, aim: AIMS[k], panel: /^h/.test(k) && k !== 'hload', ...more }]));
const JAW = [8, 60, 0, 1], STILL = [1, 1, 0, 0];

// Block model parts: [node, shape, size, place, color, turn]. Nodes: base, stage (half of the lift), carriage, tool (turns with the wrist), mouth (floor intake, folds out).
const box = (node, size, at, color, turn) => ({ node, shape: 'box', size, at, color, turn }), rod = (node, r, length, at, color, along = 'z') => ({ node, shape: 'rod', size: [r, length], at, color, along });
const pair = (f, z) => [f(z), f(-z)];
/** Two uprights with cross bars. across: z for a normal elevator, x for a sideways one. */
const frame = (node, across, half, x, y0, y1, color, w = 1, d = 2) => { const p = (a, y) => across === 'z' ? [x, y, a] : [a, y, x], s = (a, h) => across === 'z' ? [d, h, a] : [a, h, d]; return [box(node, s(w, y1 - y0), p(half, (y0 + y1) / 2), color), box(node, s(w, y1 - y0), p(-half, (y0 + y1) / 2), color), box(node, s(half * 2, 1), p(0, y1 - 0.5), color), box(node, s(half * 2, 1), p(0, y0 + 0.5), color)]; };
const chassis = (l, w, color, pan = '#c4cbcf') => [box('base', [l, 2, 1], [0, 3.5, w / 2 - 0.5], color), box('base', [l, 2, 1], [0, 3.5, -w / 2 + 0.5], color), box('base', [1, 2, w - 2], [l / 2 - 0.5, 3.5, 0], color), box('base', [1, 2, w - 2], [-l / 2 + 0.5, 3.5, 0], color), box('base', [l - 2, 0.25, w - 2], [0, 2.7, 0], pan)];
/** Suction cup or wheels at the end of a tool. */
const cup = (x, y, z, color = '#23292d') => rod('tool', 1.7, 1.6, [x, y, z], color, 'x');

/** How the teams climbed, as simple blocks: see climb.js. */
const CLIMBS = { 254: s => pull(s, '#5b666c'), 1323: s => stilts(s, '#35d06a'), 2910: s => press(s, '#ef7d32'), 2767: s => pull(s, '#f2c318'), 3647: s => press(s, '#b3262c', true), 971: s => stilts(s, '#c9de3a') };
const TEAMS = [
  { id: '254', team: '254', robot: 'Backlash', by: 'The Cheesy Poofs',
    line: 'Turret, elevator and arm. Scores to any side without turning.', scores: 'any side',
    size: { l: 27.5, w: 28 }, set: { drive: 'swerve', motor: 'Kraken X60', weight: 125, ratio: 6.75, wheel: 4, amps: 80 }, real: 'tank',
    tank: { motor: 'NEO', motors: 2, high: 7.33, low: 11.9, amps: 60, wheel: 4, space: 10.5, half: 11.75, drop: 0.125 },
    turret: [-135, 315], face: null, base: [0, 18], length: 21, hold: [14, 0, 0], panel: [14.9, 0, 0], reachIn: 5.5, angle: 20,
    joints: { turret: [492, 2500, -135, 315], lift: [65.6, 400, 0, 29], arm: [300, 1500, -110, 75], wrist: [450, 2500, -150, 120], jaw: JAW, mouth: STILL },
    // The lift goes 4 in higher and the arm 15 degrees further than in the block CAD: the binder says that the robot reaches all levels, but gives no heights
    poses: {
      stow: { name: 'Stowed', lift: 0, arm: 60, tilt: -90 }, floor: { name: 'Floor intake', lift: 0, arm: -18.6, tilt: -20, out: 2 },
      load: { name: 'Loading station', lift: 0, arm: 60, tilt: 10, out: 1.5, aim: 'load' }, ship: { name: 'Cargo ship', lift: 10.2, arm: 60, tilt: -10, out: 1.6, aim: 'ship' },
      r1: { name: 'Rocket low', lift: 0, arm: 20.9, tilt: 8, out: 2.6, aim: 1 }, r2: { name: 'Rocket middle', lift: 17.35, arm: 60, tilt: 8, out: 2.6, aim: 2 }, r3: { name: 'Rocket high', lift: 25, arm: 60, tilt: 60, out: 2.8, aim: 3 },
      hload: { name: 'Panel station', lift: 19.2, arm: -60, tilt: 0, aim: 'hload' }, h1: { name: 'Hatch low', lift: 19.2, arm: -60, tilt: 0, aim: 1, panel: true }, h2: { name: 'Hatch middle', lift: 10.8, arm: 60, tilt: 0, aim: 2, panel: true },
      h3: { name: 'Hatch high', lift: 29, arm: 75, tilt: 31, aim: 3, panel: true }, hship: { name: 'Ship hatch', lift: 19.2, arm: -60, tilt: 0, aim: 'ship', panel: true },
    },
    pub: 'Binder: frame, tank gears, turret speed and range, elevator speed, 21 in arm.', cad: true },

  { id: '1323', team: '1323', robot: 'ETR13', by: 'MadTown Robotics',
    line: 'Swerve and a straight, very tall elevator. Everything scores from the front.', scores: 'the front',
    size: { l: 30, w: 30 }, set: { drive: 'swerve', motor: 'NEO', weight: 125, ratio: 7.5, wheel: 4, amps: 60 }, real: 'swerve',
    face: [0], base: [0, 10.2], length: 0, hold: [13, 13.2, 0], panel: [19.8, 0, 0], reachIn: 5.5, angle: 20, slowUp: [5.75, 65, 0.5], handoff: 0.45,
    mouth: [-21, 6.5], disc: [21, 0],
    joints: { turret: STILL, lift: [59.5, 400, 0, 65], arm: STILL, wrist: STILL, jaw: JAW, mouth: [5, 30, 0, 1] },
    poses: poses({ stow: [0.25, 0], floor: [2.6, 0], ship: [15, 0, 2.2], r1: [4.3, 0, 3], r2: [32, 0, 3], r3: [60.4, 0, 3], hload: [8.8, 0], h1: [8.8, 0], h2: [36.8, 0], h3: [64.8, 0], hship: [8.8, 0] }),
    pub: 'Robot code: 36.5 in with bumpers, 12.5 ft/s, elevator 65 in, its speed and every scoring height, slower driving with the lift up.',
    model: [...chassis(30, 30, '#2347c5'),
      ...frame('base', 'z', 10.5, 3, 3, 42, '#2347c5'), ...pair(z => box('base', [1.2, 34, 1], [-4.5, 19, z], '#1d2226', [0, 0, -26]), 11.8), ...pair(z => box('base', [18, 13, 0.3], [-3, 11, z], '#1d2226'), 12.6),
      ...frame('stage', 'z', 9, 3, 5, 44, '#3a63ea', 1, 1.6), box('carriage', [2.2, 17, 15.5], [3.4, 17, 0], '#2a3136'),
      ...pair(z => box('carriage', [15, 9, 0.4], [10.5, 23.4, z], '#3a63ea'), 7.2), rod('carriage', 1.3, 14, [11, 29.9, 0], '#35d06a'), rod('carriage', 1.3, 14, [8, 17.4, 0], '#35d06a'),
      box('carriage', [13, 1.2, 4], [10, 10.2, 0], '#8d979d'), ...pair(z => rod('carriage', 1.5, 1.2, [18, 10.2, z], '#35d06a', 'y'), 1.5),
      ...pair(z => box('mouth', [15, 1.6, 0.4], [-7, 0, z], '#3a63ea'), 9.5), rod('mouth', 1.2, 18.6, [-14, 0, 0], '#35d06a'), rod('mouth', 1.2, 18.6, [-6, 1, 0], '#35d06a')], hinge: [-12, 14, 0, 62] },

  { id: '2910', team: '2910', robot: 'Jordan', by: 'Jack in the Bot',
    line: 'Swerve and one short arm, no elevator. Quick, but only for the low goals.', scores: 'cargo in front, panels behind',
    size: { l: 29, w: 25 }, set: { drive: 'swerve', motor: 'NEO', weight: 100, ratio: 7.8, wheel: 4, amps: 60 }, real: 'swerve',
    face: [0], base: [0, 17.4], length: 0, hold: [20.26, 7.78, 0], panel: [19.3, 0, 0], rear: [19.3, 19], reachIn: 5.5, angle: 20,
    mouth: [19.5, 6.5], disc: [-21, 0], cog: 8, gap: 15.5,
    joints: { turret: STILL, lift: STILL, arm: STILL, wrist: [180, 550, -53, 55], jaw: JAW, mouth: STILL },
    poses: poses({ stow: [0, 55], floor: [0, -51], ship: [0, 47, 2.4], r1: [0, 10, 2.6], hload: [0, 55], h1: [0, 55], hship: [0, 55] }),
    pub: 'Robot code: wheel spacing 23.5 x 19.5 in, 12 ft/s, arm speed and its angles. CAD picture: layout, arm in front and panel tool behind.',
    model: [...chassis(29, 25, '#aab3b8'),
      ...pair(z => box('base', [2, 15, 0.5], [1.5, 11, z], '#8d979d', [0, 0, -16]), 7), ...pair(z => box('base', [2, 15, 0.5], [-6, 11, z], '#8d979d', [0, 0, 22]), 7), box('base', [9, 1, 14], [-3, 17.6, 0], '#8d979d'), ...pair(z => rod('base', 1.1, 30, [-11, 18, z], '#dfe4e6', 'y'), 8.5),
      box('base', [8, 0.6, 12], [-9, 20, 0], '#6d777d'), box('base', [4, 1.2, 4], [-15.5, 19, 0], '#6d777d'), ...pair(z => rod('base', 1.4, 1.4, [-18, 19, z], '#ef7d32', 'y'), 1.5),
      ...pair(z => box('tool', [13, 5, 0.4], [5.5, 1.5, z], '#dfe4e6', [0, 0, 10]), 7.4), ...pair(z => box('tool', [4, 12, 0.4], [11.5, 7, z], '#dfe4e6'), 7.4), ...pair(z => box('tool', [11, 3.4, 0.4], [17, 13.8, z], '#dfe4e6'), 7.4), box('tool', [0.4, 11, 14.4], [12, 7, 0], '#c4cbcf'),
      ...[-5, 0, 5].map(z => rod('tool', 1.7, 3, [21.5, 14.8, z], '#6d777d')), rod('tool', 1.1, 15, [20, -0.5, 0], '#35d06a'), ...pair(z => box('tool', [9, 1.4, 0.4], [15.5, -0.3, z], '#dfe4e6'), 7.4)] },

  { id: '2767', team: '2767', robot: 'Airtight', by: 'Stryke Force',
    line: 'Swerve and a sideways elevator. One suction arm swings to the left or right.', scores: 'left and right',
    size: { l: 28, w: 28 }, set: { drive: 'swerve', motor: 'NEO', weight: 120, ratio: 7.8, wheel: 4, amps: 60 }, real: 'swerve',
    face: [90, -90], plane: 90, flip: true, base: [0, 9.9], length: 0, hold: [26.5, 0, 0], panel: [20.3, 0, 0], reachIn: -3, angle: 20, handoff: 0.6,
    mouth: [21, 6.5], chute: [23, 36],
    joints: { turret: STILL, lift: [73.5, 330, 0, 60.7], arm: STILL, wrist: [293, 733, -91, 271], jaw: JAW, mouth: [2.5, 12, 0, 1] },
    poses: poses({ stow: [6, 90], floor: [25, -90], load: [32.8, -90, null, { face: [0] }], ship: [29, 0, 0.5], r1: [17.8, 0, 0.5], r2: [45.8, 0, 0.5], r3: [60.5, 30, 0.6], hload: [9.1, 0], h1: [9.1, 0], h2: [37.1, 0], h3: [56.2, 26], hship: [9.1, 0] }),
    pub: 'Robot code: elevator heights and speed (its carriage moves twice as far), arm speed and angles.',
    model: [...chassis(28, 28, '#f2c318'),
      ...frame('base', 'z', 12, -5, 3, 40, '#f2c318'), ...frame('base', 'z', 12, -9, 3, 40, '#f2c318'), ...frame('stage', 'z', 10.4, -5, 5, 42, '#d9ab0c', 1, 1.6),
      box('carriage', [2, 8, 20], [-3.6, 9.9, 0], '#2a3136'), rod('carriage', 3.6, 1.2, [-2, 9.9, 0], '#6d777d', 'x'),
      box('tool', [19, 2, 1.4], [8.5, 0, 0], '#f2c318'), box('tool', [1.2, 8.6, 1.6], [17.6, 0, 0], '#2a3136'), cup(18.8, 3.7, 0), cup(18.8, -3.7, 0), cup(18.8, 0, 3.4), cup(18.8, 0, -3.4), box('tool', [1.2, 1.6, 8], [17.6, 0, 0], '#2a3136'),
      ...pair(z => box('mouth', [15, 1.6, 0.4], [7, 0, z], '#f2c318'), 9.5), rod('mouth', 1.3, 18.6, [14, 0, 0], '#2f7be0'), rod('mouth', 1.3, 18.6, [7, 1, 0], '#2f7be0')], hinge: [11.5, 14, 0, 70] },

  { id: '3647', team: '3647', robot: 'MAUL', by: 'Millennium Falcons',
    line: 'Tank drive, sideways elevator and a long arm with two ends: cargo on one, panels on the other.', scores: 'front and back',
    size: { l: 28, w: 27 }, set: { drive: 'tank', motor: 'NEO', weight: 115, ratio: 7.8, wheel: 4, amps: 60 }, real: 'tank',
    tank: { motor: 'MiniCIM', motors: 3, high: 9.375, amps: 45, wheel: 6, space: 10.5, half: 11.5, drop: 0.125 },
    face: [0, 180], flip: true, base: [0, 17], length: 0, hold: [20, 0, 0], panel: [22.5, 0, 180], reachIn: 5.5, angle: 60, handoff: 0.2,
    mouth: [21, 6.5],
    joints: { turret: STILL, lift: [85, 400, 0, 58], arm: STILL, wrist: [260, 900, -40, 220], jaw: JAW, mouth: [5, 30, 0, 1] },
    poses: poses({ stow: [10, 90], floor: [0, -30], ship: [24, 0, 1.8], r1: [9.8, 5, 2.6], r2: [37.8, 5, 2.6], r3: [55, 30, 2.8], hload: [2, 180], h1: [2, 180], h2: [30, 180], h3: [58, 180], hship: [2, 180] }),
    pub: 'Binder: 16.4 ft/s, 6 in wheels 10.5 in apart, gears of drive, elevator and arm, 60° panel tool. Forum: about 115 lb.',
    model: [...chassis(28, 27, '#23292d'),
      ...frame('base', 'x', 10.5, 4, 3, 43, '#23292d'), ...frame('stage', 'x', 9.1, 4, 5, 44, '#3a4348', 1, 1.6), box('base', [18, 5, 0.4], [0, 8, 13.2], '#b3262c'),
      ...frame('carriage', 'x', 7.6, 4, 9, 25, '#b3262c', 1, 1.2), rod('carriage', 7, 0.8, [0, 17, 2.6], '#2a3136', 'z'),
      box('tool', [36, 1.5, 1.5], [-2, 0, 0], '#b3262c'), ...pair(z => box('tool', [6, 13, 0.4], [18.5, 0, z], '#3a4348'), 6.8), box('tool', [0.5, 13, 13.4], [15.6, 0, 0], '#3a4348'), rod('tool', 1, 15, [21, 6.6, 0], '#23292d'), rod('tool', 1, 15, [21, -6.6, 0], '#23292d'),
      ...pair(z => rod('tool', 1.5, 1.6, [-21, 1.2, z], '#6d777d', 'y'), 1.5), box('tool', [2, 3, 3], [-19, 0, 0], '#23292d'),
      ...pair(z => box('mouth', [16, 1.4, 0.4], [8, 0, z], '#23292d'), 10.6), rod('mouth', 0.9, 21, [16, 0, 0], '#b3262c'), ...[-8, -4, 0, 4, 8].map(z => rod('mouth', 1.6, 1.8, [6, 0, z], '#6d777d'))], hinge: [9, 15, 0, 72] },

  { id: '971', team: '971', robot: 'Tachyon', by: 'Spartan Robotics',
    line: 'Small, light tank robot. A quick elevator with a suction wrist that flips front to back.', scores: 'front and back',
    size: { l: 28, w: 22 }, set: { drive: 'tank', motor: 'NEO', weight: 85, ratio: 7.8, wheel: 4, amps: 60 }, real: 'tank',
    tank: { motor: 'CIM', motors: 2, high: 5.78, amps: 60, wheel: 4, space: 10, half: 8.86, drop: 0.125 },
    face: [0, 180], flip: true, base: [0, 17.5], length: 0, hold: [24, 0, 0], panel: [19.5, 0, 0], reachIn: -3, angle: 20, handoff: 0.35,
    mouth: [21, 6.5],
    joints: { turret: STILL, lift: [157, 512, 0, 62.6], arm: STILL, wrist: [450, 2292, -48, 260], jaw: JAW, mouth: [5, 30, 0, 1] },
    poses: poses({ stow: [6, 90], floor: [12.2, -32], load: [15.6, 27, 0.5], ship: [12.4, 21, 0.5], r1: [3, 17, 0.5], r2: [29.4, 21, 0.5], r3: [52.2, 35, 0.6], hload: [1.5, 0], h1: [1.5, 0], h2: [29.5, 0], h3: [57.5, 0], hship: [1.5, 0] }),
    pub: 'Robot code: wheel spacing 17.7 in, 85 lb, drive gears, elevator travel and speed, wrist range, speed and scoring angles.',
    model: [...chassis(28, 22, '#23292d'),
      ...frame('base', 'z', 5.5, -2, 3, 46, '#23292d'), ...frame('stage', 'z', 4.2, -2, 5, 47, '#3a4348', 1, 1.6), ...frame('base', 'z', 9.3, -9, 3, 36, '#c4cbcf', 1, 1), box('carriage', [2, 9, 6.6], [-0.4, 17.5, 0], '#15191b'),
      box('tool', [15, 1.6, 1.6], [7, 0, 0], '#15191b'), rod('tool', 2.6, 2.4, [15.6, 0, 0], '#c9de3a', 'x'), rod('tool', 3.6, 0.8, [17.1, 0, 0], '#d9532c', 'x'), ...pair(z => rod('tool', 1.3, 1, [17.8, 0, z], '#23292d', 'x'), 5.4), box('tool', [0.8, 1, 12], [16.8, 0, 0], '#15191b'),
      ...pair(z => box('mouth', [17, 1.5, 0.4], [8, 0, z], '#dfe8ec'), 8.6), rod('mouth', 1.2, 17, [16, 0, 0], '#35d06a')], hinge: [8, 13, 0, 80] },
];
/** Teams first, then the ported robots. A robot without a group is a robot of a team. */
const HOW = { // what is known about the real climbers, and what is not
  254: 'The real robot pulled itself up on a suction pad and hung on the edge of level 3.', 1323: 'The real robot had legs. Level 3 is a guess.', 2910: 'The real robot pressed down on the platform in front and lifted its rear.',
  2767: 'The real robot used its suction tool for the climb. Level 3 is a guess.', 3647: 'The real robot pushed itself up with a pogo stick.', 971: 'The real robot climbed on stilts.',
};
for (const r of TEAMS) r.climb = { ...CLIMBS[r.id](r.size), text: `${HOW[r.id]} The blocks, the way up and the time are a guess.` };
export const ROBOTS = [...TEAMS, ...BOTS], GROUPS = ['Teams', ...new Set(BOTS.map(r => r.group))], groupOf = r => r.group ?? 'Teams';
export const robotById = id => ROBOTS.find(r => r.id === id) ?? ROBOTS[0];
