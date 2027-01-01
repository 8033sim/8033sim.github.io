// Starting spots of the waiting room: every robot, both alliances.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, DT } from '../src/drive.js'; import { Game } from '#game/game.js'; import { ROBOTS } from '#game/robots.js'; import { IN } from '#game/field.js'; import { SPOT, fits, place } from '../src/room.js'; import { GAME } from '#game/ui.js'; import { MIRROR } from '#game/start.js';
await RAPIER.init();
const FIELD = { // open: a place that is only for practice. no: where nobody can start, [d, z]. more: other places where a robot has to stand still
  2019: { open: [150, 40, 30], no: { 'inside the cargo ship': [240, 0], 'in the depot': [24, 76], 'over the middle line': [310, 90], 'in the wall': [5, 0], 'in the rocket': [229, 150] }, more: [{ d: 67.5, z: 38, turn: 90 }, { d: 150, z: 40, turn: 30 }] },
  2023: { open: [270, -20, 30], no: { 'on the charge station': [153, 50], 'on its ramp': [180, 20], 'in the grid': [40, 50], 'on the barrier': [90, -58], 'over the middle line': [318, 90], 'in the wall': [5, 0] }, more: [{ d: 76, z: 16.6, turn: 90 }, { d: 155, z: 130, turn: 0 }, { d: 102, z: -35, turn: 180 }, { d: 270, z: -20, turn: 30 }] },
}[GAME.id];
for (const spec of ROBOTS) test(`${spec.id} starting spots`, () => {
  for (const side of ['blue', 'red']) {
    const sim = new DriveSim(RAPIER, {}, spec), g = new Game(sim, side); g.step();
    const ground = (x, z) => { const h = sim.world.castRay(new RAPIER.Ray({ x: x * IN, y: 3, z: z * IN }, { x: 0, y: -1, z: 0 }), 4, true, undefined, 0x00010001, undefined, sim.body); return h ? (3 - h.timeOfImpact) / IN : 0; };
    const at = (d, z, turn = 0) => fits({ d, z, turn }, side, spec.size, ground);
    assert.ok(fits(SPOT, side, spec.size, ground)?.legal, `${side} normal spot is legal`);
    const p = at(...FIELD.open); assert.ok(p && !p.legal, `${side} open carpet is only for practice`);
    for (const [what, spot] of Object.entries(FIELD.no)) assert.equal(at(...spot), null, `${side} not ${what}`);
    const a = place({ d: 100, z: 30, turn: 20 }, 'blue'), b = place({ d: 100, z: 30, turn: 20 }, 'red'); assert.ok(Math.abs(a.x + b.x) < 1e-9 && Math.abs(a.z + (MIRROR ? -b.z : b.z)) < 1e-9, 'red is the turned or mirrored blue');
    for (const s of [SPOT, ...FIELD.more]) { // it stands still where it was put
      const q = fits(s, side, spec.size, ground); if (!q) continue; sim.reset(q.x * IN, q.z * IN, q.heading, q.y * IN + 0.002); sim.drive({ x: 0, z: 0, turn: 0 }); for (let t = 0; t < 1; t += DT) g.step();
      const e = sim.body.translation(); assert.ok(Math.hypot(e.x / IN - q.x, e.z / IN - q.z) < 1 && sim.upright, `${side} stays at ${JSON.stringify(s)}: ${(e.x / IN).toFixed(1)} ${(e.z / IN).toFixed(1)}`);
    }
  }
});
