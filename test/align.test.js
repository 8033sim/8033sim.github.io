// Auto align: from many places, turned any way, hold the button, shoot when it stops. ROBOT=1323 runs one robot.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, DT } from '../src/drive.js'; import { Game } from '../src/game.js'; import { ROBOTS } from '../src/robots.js'; import { IN } from '../src/field.js';
await RAPIER.init(); let r = 5; const rnd = () => (r = r * 48271 % 2147483647) / 2147483647;
const step = (g, s, stop) => { let t = 0; for (; t < s && !stop?.(); t += DT) { g.sim.drive({ x: 0, z: 0, turn: 0, robot: false, slow: false }); g.step(); } return t; };
const empty = g => { if (g.held) g.put(g.held, 'none', [0, -5, 0]); g.held = null; };
const some = process.env.ROBOT?.split(','), runs = [...ROBOTS.map(s => [s, {}]), [ROBOTS[0], { drive: 'tank' }]];
for (const [spec, set] of runs) {
  if (some && !some.includes(spec.id)) continue; const name = spec.id + (set.drive ? ' tank' : '');
  const make = (side, list) => { const g = new Game(new DriveSim(RAPIER, set, spec), side); g.autoAim = !!spec.turret; empty(g); if (list) g.take(g.free(g[list])); if (list === 'balls') { for (const b of g.bays) { if (b.ball) { g.put(b.ball, 'none', [0, -5, 0]); b.ball = null; } if (!b.panel) g.hang(g.free(g.panels), b, true); } } g.tally(); return g; };
  for (const key of (process.env.POSES?.split(',') ?? ['h1', 'h2', 'h3', 'hship', 'r1', 'r2', 'r3', 'ship', 'hload', 'load'])) if (spec.poses[key]) test(`${name} aligns for ${key}`, () => {
    let good = 0, all = 0, time = 0; const bad = [], list = /^h(?!load)/.test(key) ? 'panels' : /load/.test(key) ? null : 'balls';
    for (const side of ['blue', 'red']) for (let i = 0; i < 9; i++) {
      const g = make(side, list), goals = g.open(key), p = goals[Math.floor(rnd() * goals.length)], out = 45 + rnd() * 60, off = (rnd() - 0.5) * 60, x0 = p.at[0] + p.n[0] * out - p.n[2] * off, z0 = p.at[2] + p.n[2] * out + p.n[0] * off, lim = 158 - 26, x = x0, z = Math.abs(x0) < 132 && Math.abs(z0) < 55 ? (Math.sign(z0) || 1) * 55 : Math.abs(Math.abs(x0) - 96) < 44 && Math.abs(z0) > 100 ? Math.sign(z0) * 100 : z0; // not inside the cargo ship or a rocket
      g.sim.reset(x * IN, Math.max(-lim, Math.min(lim, z)) * IN, rnd() * 6.28); g.setPose(key); step(g, 0.02); const want = rnd() < 0.5 ? 'left' : 'right'; g.setAlign(want); const goal = g.pilot?.goal, before = g.score[side];
      const t = step(g, g.sim.tank ? spec.poses.h1?.ways?.every(w => w.face % 180) ? 13 : 8 : 6, () => list ? g.pilot?.done && g.ready : g.held); const near = g.pilot?.near, ready = g.ready; if (list) { g.shoot(); step(g, 0.9); } all++; const ok = list ? g.score[side] > before && (list === 'balls' || goal.panel) : !!g.held;
      if (ok) { good++; time += t; } else { const b = g.sim.body.translation(); bad.push(`${side} ${want} from ${x.toFixed(0)} ${z.toFixed(0)} goal ${goal?.at.map(Math.round)} now ${(b.x / IN).toFixed(0)} ${(b.z / IN).toFixed(0)} heading ${(g.sim.heading * 57.3).toFixed(0)} t ${t.toFixed(1)} near ${near} ready ${ready}`); }
    }
    console.log(name, key, good, 'of', all, `mean ${(time / good).toFixed(1)} s`); if (bad.length) console.log('   ' + bad.slice(0, 3).join('\n   ')); assert.ok(good >= all * 0.85);
  });
}
test('left and right pick the two hatches of a rocket, and the button without a height picks the lowest', () => {
  if (some && !some.includes('254')) return;
  for (const s of [1, -1]) { const x = []; for (const side of ['left', 'right']) { const g = new Game(new DriveSim(RAPIER), 'blue'); empty(g); g.take(g.free(g.panels)); g.setPose('stow'); g.sim.reset(-96 * IN, s * 85 * IN, 0); g.setAlign(side); assert.equal(g.pose, 'h1'); x.push(g.pilot.goal.at[0]); } assert.ok(s > 0 ? x[0] > x[1] : x[0] < x[1]); }
});
test('letting go gives the robot back, and scoring ends the align', () => { if (some && !some.includes('254')) return; const g = new Game(new DriveSim(RAPIER), 'blue'); empty(g); g.take(g.free(g.panels)); g.sim.reset(-96 * IN, 85 * IN, 0); g.setAlign('left'); step(g, 0.5); assert.ok(g.sim.speed > 0.2); g.setAlign(null); step(g, 1); assert.ok(g.sim.speed < 0.05); g.setAlign('left'); step(g, 5, () => g.pilot?.done && g.ready); g.shoot(); step(g, 0.1); assert.equal(g.pilot, null); assert.equal(g.score.blue, 2); });
