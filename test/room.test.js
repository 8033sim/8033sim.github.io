// Starting spots of the waiting room: every robot, both alliances.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, DT } from '../src/drive.js'; import { Game } from '../src/game.js'; import { ROBOTS } from '../src/robots.js'; import { IN } from '../src/field.js'; import { SPOT, fits, place } from '../src/room.js';
await RAPIER.init();
for (const spec of ROBOTS) test(`${spec.id} starting spots`, () => {
  for (const side of ['blue', 'red']) {
    const sim = new DriveSim(RAPIER, {}, spec), g = new Game(sim, side); g.step();
    const ground = (x, z) => { const h = sim.world.castRay(new RAPIER.Ray({ x: x * IN, y: 3, z: z * IN }, { x: 0, y: -1, z: 0 }), 4, true, undefined, 0x00010001, undefined, sim.body); return h ? (3 - h.timeOfImpact) / IN : 0; };
    const at = (d, z, turn = 0) => fits({ d, z, turn }, side, spec.size, ground);
    assert.ok(fits(SPOT, side, spec.size, ground)?.legal, `${side} normal spot is legal`);
    const p = at(150, 40, 30); assert.ok(p && !p.legal, `${side} open carpet is only for practice`);
    assert.equal(at(240, 0), null, `${side} not inside the cargo ship`); assert.equal(at(24, 76), null, `${side} not in the depot`); assert.equal(at(310, 90), null, `${side} not over the middle line`); assert.equal(at(5, 0), null, `${side} not in the wall`); assert.equal(at(229, 150), null, `${side} not in the rocket`);
    const a = place({ d: 100, z: 30, turn: 20 }, 'blue'), b = place({ d: 100, z: 30, turn: 20 }, 'red'); assert.ok(Math.abs(a.x + b.x) < 1e-9 && Math.abs(a.z + b.z) < 1e-9);
    for (const s of [SPOT, { d: 67.5, z: 38, turn: 90 }, { d: 150, z: 40, turn: 30 }]) { // it stands still where it was put
      const q = fits(s, side, spec.size, ground); if (!q) continue; sim.reset(q.x * IN, q.z * IN, q.heading, q.y * IN + 0.002); sim.drive({ x: 0, z: 0, turn: 0 }); for (let t = 0; t < 1; t += DT) g.step();
      const e = sim.body.translation(); assert.ok(Math.hypot(e.x / IN - q.x, e.z / IN - q.z) < 1 && sim.upright, `${side} stays at ${JSON.stringify(s)}: ${(e.x / IN).toFixed(1)} ${(e.z / IN).toFixed(1)}`);
    }
  }
});
