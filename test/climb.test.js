// The climb: every robot that has one drives to its platform, goes up, scores, and comes down again. ROBOT=a13 runs one robot.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, DT } from '../src/drive.js'; import { Game } from '../src/game.js'; import { ROBOTS, robotById } from '../src/robots.js'; import { IN, HALF_L } from '../src/field.js'; import { HAB, length, along } from '../src/climb.js'; import { values } from '../src/rig.js';
await RAPIER.init(); const some = process.env.ROBOT?.split(','), mine = id => !some || some.includes(id), list = ROBOTS.filter(r => r.climb && mine(r.id));
const step = (g, s, { hold = false, back = false, stop, x = 0 } = {}) => { let t = 0; for (; t < s && !stop?.(); t += DT) { g.setClimb(hold, back); g.sim.drive({ x, z: 0, turn: 0, robot: false, slow: false }); g.step(); } return t; };
const make = (id, side = 'blue', set = {}, d = 130, z = 20, turn = 0.4, match = false) => { const g = new Game(new DriveSim(RAPIER, set, robotById(id)), side, undefined); g.autoAim = false; if (match) g.newField?.(true); const k = side === 'blue' ? 1 : -1; g.sim.reset(k * (d - HALF_L) * IN, z * IN, turn); g.setPose('stow'); step(g, 0.3); return g; };
const where = g => { const p = g.sim.body.translation(); return { d: HALF_L + (g.side === 'blue' ? 1 : -1) * p.x / IN, y: p.y / IN, z: p.z / IN }; };
test('the robots with a climber in their design have a climb', () => { if (some) return; assert.deepEqual(list.map(r => r.id).sort(), ['1323', '254', '2767', '2910', '3647', '971', 'a01', 'a04', 'a07', 'a09', 'a11', 'a12', 'a13', 'a14', 'a19', 'a20', 'a21', 'a22']); });
for (const spec of list) test(`${spec.id} climbs on both sides`, () => {
  const c = spec.climb, out = [];
  for (const k in c.steps[0].to) if (!c.bodies) assert.ok(k in values(spec.rig, {}) || k in spec.joints, k);
  for (const side of ['blue', 'red']) for (const [d, z, turn] of [[130, 20, 0.4], [150, -60, 2.5]]) {
    const g = make(spec.id, side, {}, d, z, turn), line = step(g, 14, { hold: true, stop: () => g.up > 0 }); assert.ok(g.up > 0, `${side}: no start, ${g.note ?? ''} ${JSON.stringify(where(g))} heading ${(g.sim.heading * 57.3).toFixed(0)}`);
    let jump = 0, old = where(g); const end = c.hold ? c.steps[c.hold].t : length(c), up = step(g, end + 4, { hold: true, stop: () => { const w = where(g); jump = Math.max(jump, Math.hypot(w.d - old.d, w.y - old.y, w.z - old.z)); old = w; return c.hang ? g.up >= end - 1e-6 : g.up === 0; } }); step(g, 2);
    const w = where(g); assert.ok(jump < 1, `jumps ${jump.toFixed(1)} in`); assert.equal(g.level, c.level, `${side} level ${g.level} at ${JSON.stringify(w)}`); assert.equal(g.hab, HAB[c.level]); assert.equal(g.f.hab(side), HAB[c.level]); assert.ok(g.sim.upright, 'fell over'); out.push(`${line.toFixed(1)}+${up.toFixed(1)}`);
    if (c.hang) { step(g, end + 3, { back: true, stop: () => g.up === 0 }); assert.equal(g.up, 0, 'does not come down'); step(g, 0.5); assert.ok(where(g).y < 5, 'not on level 1'); const k = side === 'blue' ? 1 : -1; step(g, 1.5, { x: k * 1 }); assert.ok(where(g).d > 90, 'does not drive away'); }
  }
  console.log(spec.id, spec.by ?? '', 'line up + climb s:', out.join('  '));
});
const a = id => mine(id) && ROBOTS.some(r => r.id === id);
test('feet stay on level 1 and arms on the platform', () => { for (const { id, climb } of list) { let last = { up: 0, on: 0 }; for (let t = 0; t <= length(climb); t += 0.05) { const w = along(climb, t); assert.ok(w.up > -0.01 && w.up < 21 && Math.abs(w.up - last.up) < 1.1 && Math.abs(w.on - last.on) < 2.2, `${id} at ${t.toFixed(2)}: ${JSON.stringify(w)}`); last = w; } } });
test('letting go stops the climb, steering goes back down', () => {
  if (!a('a01')) return; const g = make('a01'); step(g, 14, { hold: true, stop: () => g.up > 3 }); step(g, 2); assert.ok(Math.abs(g.up - 3) < 0.05); assert.equal(g.level, 1); const y = where(g).y; assert.ok(y > 15); g.shoot(); g.choose('h1'); assert.equal(g.pose, 'stow');
  step(g, 5, { back: true, stop: () => g.up === 0 }); assert.equal(g.up, 0); step(g, 1, { x: 1 }); assert.ok(where(g).d > 75 && where(g).y < 4); step(g, 10, { hold: true, stop: () => g.up > 0 }); assert.ok(g.up > 0, 'it can start again');
});
test('no climb far from the HAB, and no climber says so', () => { if (some) return; for (const [id, d] of [['254', 330], ['a02', 100]]) { const g = make(id, 'blue', {}, d); step(g, 1, { hold: true }); assert.equal(g.up, 0); assert.ok(g.sim.speed < 0.1); assert.match(g.event.text, /HAB/); } });
test('a robot on the platform can drive there and leave again', () => { if (!a('a07')) return; const g = make('a07'); step(g, 20, { hold: true, stop: () => g.level === 3 }); step(g, 0.5); step(g, 3, { x: 1 }); assert.ok(where(g).d > 80, JSON.stringify(where(g))); assert.ok(g.sim.upright); });
test('another robot on the platform blocks the climb', () => {
  if (!a('a01')) return; const g = make('a01'), b = new Game(new DriveSim(RAPIER, {}, robotById('254'), g.f.world), 'blue', g.f, 1); b.sim.reset((26 - HALF_L) * IN, 0, 0, 22.1 * IN); step(g, 16, { hold: true }); assert.ok(g.up > 1 && g.up < length(g.spec.climb), `${g.up}`); assert.equal(g.level, 1);
  b.sim.reset(0, 2, 0); step(g, 9, { hold: true }); assert.equal(g.level, 3);
});
test('in a match the climb counts in the end game, for a robot that left its HAB', () => {
  if (!a('254')) return; const g = make('254'); g.newField(true); g.sim.reset((70 - HALF_L) * IN, 0, 0); g.go(); step(g, 16, { hold: true }); assert.equal(g.level, 3); assert.equal(g.hab, 0); g.f.clock = 125; step(g, 0.1); assert.equal(g.hab, 0, 'it never left');
  step(g, 8, { back: true, stop: () => g.up === 0 }); step(g, 2, { x: 1 }); assert.ok(g.out); step(g, 14, { hold: true }); assert.equal(g.hab, 12); g.f.clock = 149.9; step(g, 2); assert.ok(g.over); const y = where(g).y; step(g, 2, { back: true }); assert.ok(Math.abs(where(g).y - y) < 0.1, 'it stays there'); assert.equal(g.hab, 12);
});
test('the Elevator Operator lifts a partner', () => {
  if (!a('a13')) return; for (const id of ['a02', '971', '1323', 'a21', 'a05', '254']) { const g = make('a13'); step(g, 16, { hold: true, stop: () => g.spent }); assert.equal(g.level, 3);
    const b = new Game(new DriveSim(RAPIER, {}, robotById(id), g.f.world), 'blue', g.f, 1); b.sim.reset((140 - HALF_L) * IN, where(g).z * IN, Math.PI); b.out = true; step(g, 0.3);
    const both = (s, hold, x, stop) => { for (let t = 0; t < s && !stop?.(); t += DT) { g.setClimb(hold); g.sim.drive({ x: 0, z: 0, turn: 0 }); b.sim.drive({ x: b.sim.tank ? -x : x, z: 0, turn: 0, robot: false }); g.f.step?.(g.f.robots) ?? g.step(); } };
    step(g, 0.1); both(2.5, false, -0.35); both(0.3, false, 0); const w = where(b); console.log(id, 'on the forks', JSON.stringify(w), 'up', g.up.toFixed(2)); both(7, true, 0); both(0.5, false, 0); console.log('   after', JSON.stringify(where(b)), b.level, g.level, 'up', g.up.toFixed(2)); assert.equal(b.level, 3); assert.equal(g.level, 3); assert.equal(g.f.hab('blue'), 24);
  }
});
test('a robot parked in front of the platform: the driver gets a message, and the climb starts when it leaves', () => {
  if (!a('a20')) return; const g = make('a20', 'blue', {}, 130, 0), b = new Game(new DriveSim(RAPIER, {}, robotById('254'), g.f.world), 'blue', g.f, 1); b.sim.reset((67.5 - HALF_L) * IN, 0, 0); g.event = null; step(g, 6, { hold: true }); assert.equal(g.up, 0); assert.match(g.event?.text ?? '', /in the way/); b.sim.reset(0, 2, 0); step(g, 12, { hold: true, stop: () => g.level === 3 }); assert.equal(g.level, 3);
});
