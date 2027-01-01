// 01: one long arm. A pivot on a tower, a tube that gets longer, a wrist, and a claw that takes both pieces.
import { box, rod, tube, pair, chassis } from '../blocks.mjs';
const L = 28, W = 28, P = [-9, 40], BLUE = '#2f7be0', DARK = '#23292d', GREY = '#8d979d', GREEN = '#35d06a';
const OPEN = 3.9, CUBE = 2.35; // how far each finger is open: for the pickup, and with a cube (0 holds a cone)
export default {
  id: 'b01', number: '01', name: 'Long Arm', group: 'Archetypes', kind: 'All nodes',
  line: 'A pivot arm that gets longer, with a wrist and one claw for cones and cubes. Everything happens in front.',
  good: 'Takes both pieces from the floor, the shelf and the chute, and reaches all nodes with the bumper on the grid.',
  weak: 'The long arm makes it slow to settle and moves its weight up and forward. It has to turn round between pickup and grid.',
  frame: { l: L, w: W }, weight: 118, cog: 9.5, // guess: from the blocks, the arm is stowed
  drive: { type: 'swerve', motor: 'Kraken X60', ratio: 6.75, wheel: 4, amps: 80 },
  // speed and acceleration come from motor, gears and load: see motion() in make.mjs. load: pounds at inches from the axle (turn) or pounds (slide). Loads are guesses
  joints: {
    Arm: { kind: 'turn', range: [-78, 75], motor: 'Kraken X60', motors: 2, ratio: 160, load: [22, 36] },
    Extend: { kind: 'slide', range: [0, 32], motor: 'Kraken X60', motors: 1, ratio: 16, drum: 1.5, stages: 2, load: [14] },
    Pitch: { kind: 'turn', range: [-95, 30], motor: 'Kraken X60', motors: 1, ratio: 80, load: [6, 7] }, // angle of the claw against the floor. The code of the robot keeps it while the arm moves
    Jaw: { kind: 'slide', range: [0, OPEN], speed: 16, accel: 120 }, // guess: a small air cylinder
    Wrist: { kind: 'turn', range: [-100, 100], follow: { Pitch: 1, Arm: -1 } },
    'Extend 1': { kind: 'slide', range: [0, 16], follow: { Extend: 0.5 } }, 'Extend 2': { kind: 'slide', range: [0, 16], follow: { Extend: 0.5 } },
  },
  bodies: {
    BOOM: { on: 'base', joint: 'Arm', at: [...P, 0], axis: [0, 0, 1] },
    'BOOM 2': { on: 'BOOM', joint: 'Extend 1', at: [...P, 0], axis: [1, 0, 0] },
    'BOOM 3': { on: 'BOOM 2', joint: 'Extend 2', at: [...P, 0], axis: [1, 0, 0] },
    HEAD: { on: 'BOOM 3', joint: 'Wrist', at: [20, P[1], 0], axis: [0, 0, 1] },
    'FINGER RIGHT': { on: 'HEAD', joint: 'Jaw', at: [20, P[1], 0], axis: [0, 0, 1] }, 'FINGER LEFT': { on: 'HEAD', joint: 'Jaw', at: [20, P[1], 0], axis: [0, 0, -1] },
  },
  tools: { cone: { body: 'HEAD', at: [29, P[1], 0], way: [1, 0, 0], up: [0, 1, 0] }, cube: { body: 'HEAD', at: [29, P[1], 0], way: [1, 0, 0], up: [0, 1, 0] } },
  // the order counts: what a later rule needs wins over an earlier one
  rules: [
    { joint: 'Pitch', between: [-96, -30], needs: { Extend: [14, 32] } }, // the claw points down only in front of the bumper
    { joint: 'Pitch', between: [-96, -4], needs: { Arm: [-48, 75] } },
    { joint: 'Extend', between: [4, 40], needs: { Arm: [-50, 75] } },     // out of the frame first
    { joint: 'Extend', between: [18, 40], needs: { Arm: [2, 75] } },      // the long part only above the middle row
  ],
  // to: joints by hand. goal: the solver finds Arm, Extend and Pitch. pitch: angle of the claw against the floor
  poses: {
    stow: { to: { Arm: -73 } }, carryCone: { to: { Arm: 70 } }, carryCube: { to: { Arm: 70, Jaw: CUBE } }, // with a piece the arm is up: it comes down on the nodes from above
    floorCone: { goal: { x: 31, y: 6.4, pitch: 0 }, to: { Jaw: OPEN } }, tipCone: { goal: { x: 27, y: 2.6, pitch: -90 }, to: { Jaw: OPEN } }, floorCube: { goal: { x: 30.5, y: 4.75, pitch: -20 }, to: { Jaw: OPEN } },
    shelfCone: { goal: { gap: 8, pitch: 0 }, to: { Jaw: OPEN } }, shelfCube: { goal: { gap: 8, pitch: 0 }, to: { Jaw: OPEN } },
    chuteCone: { goal: { gap: 14, out: 4, up: 7.5, pitch: 0 }, to: { Jaw: OPEN } }, chuteCube: { goal: { gap: 14, out: 4, up: 6.5, pitch: 0 }, to: { Jaw: OPEN } },
    lowCone: { goal: { gap: 8, out: 7, over: 7, pitch: -28 }, out: 1.5 }, midCone: { goal: { gap: 1, over: 2.5, pitch: 0 }, out: 0 }, highCone: { goal: { gap: 1, over: 2.5, pitch: 0 }, out: 0 },
    lowCube: { goal: { gap: 8, out: 7, over: 7, pitch: -28 }, to: { Jaw: CUBE }, out: 1.5 }, midCube: { goal: { gap: 1, over: 5.5, pitch: 0 }, to: { Jaw: CUBE }, out: 0 }, highCube: { goal: { gap: 2, over: 5.5, pitch: 0 }, to: { Jaw: CUBE }, out: 0 },
  },
  blocks: [
    ...chassis(L, W, BLUE, [-9.5, 6.2, 0]), ...pair(s => box('base', GREY, [5, 2, 5], [8, 3.9, s * 9])),
    ...pair(s => tube('base', BLUE, [P[0], 4.5], [P[0], P[1] + 1], s * 8.5)), ...pair(s => tube('base', BLUE, [6, 4.5], [P[0] + 1, 32], s * 8.5)), box('base', BLUE, [1, 2, 16], [-9, 18, 0]),
    ...pair(s => rod('base', DARK, 2, 2.4, [P[0], P[1], s * 6.5], 'z')), rod('BOOM', GREY, 0.75, 10.4, [...P, 0], 'z', { hub: true }),
    box('BOOM', GREY, [28, 2.5, 2.5], [2, P[1], 0]), box('BOOM 2', '#c4cbcf', [25, 2, 2], [4.5, P[1], 0]), box('BOOM 3', GREY, [23, 1.5, 1.5], [7.5, P[1], 0]),
    rod('HEAD', DARK, 1.2, 3.4, [20, P[1], 0], 'z', { hub: true }), box('HEAD', BLUE, [2.6, 2, 2], [21.4, P[1], 0], { hub: true }), box('HEAD', BLUE, [1, 3, 13.4], [23.2, P[1], 0]),
    ...pair(s => box(s > 0 ? 'FINGER RIGHT' : 'FINGER LEFT', GREY, [7.4, 2.4, 0.4], [27.5, P[1], s * 3.7])), ...[27, 30].flatMap(x => pair(s => rod(s > 0 ? 'FINGER RIGHT' : 'FINGER LEFT', GREEN, 1, 3.2, [x, P[1], s * 3], 'y'))),
  ],
};
