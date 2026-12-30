import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, DT, DEFAULTS } from '../src/drive.js';
import { IN, HALF_L, HALF_W } from '../src/field.js';
await RAPIER.init();
const FT = 0.3048, run = (s, t, each) => { for (let i = 0; i < t / DT; i++) { s.step(); each?.(s); } };
const make = (set, x = -5.0, z = 2.0, h = 0) => { const s = new DriveSim(RAPIER, set); s.reset(x, z, h); run(s, 0.3); return s; };
const at = s => { const p = s.body.translation(); return [p.x, p.y, p.z].map(v => +(v / IN).toFixed(1)); };

test('stands still and level', () => {
  const s = make(); const a = at(s); run(s, 3); const b = at(s);
  assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.2, `${a} ${b}`); assert.ok(Math.abs(b[1]) < 0.4, `height ${b[1]}`);
  assert.ok(Math.abs(s.modules.reduce((n, m) => n + m.load, 0) / (s.mass * 9.81) - 1) < 0.03);
});
test('top speed fits the gearing', () => {
  const s = make({}, -7.0, 2.2); s.reset(-4.5, 2.2); s.drive({ x: 1 }); let top = 0, t90 = 0; run(s, 1.6, q => { top = Math.max(top, q.speed); if (!t90 && q.speed > 0.9 * q.top) t90 = q.t; });
  const free = 6000 / 60 / 6.75 * Math.PI * 4 / 12; console.log('swerve free', free.toFixed(1), 'reached', (top / FT).toFixed(1), 'ft/s; 90% after', (t90 - 0.3).toFixed(2), 's');
  assert.ok(top / FT > free * 0.88 && top / FT <= free * 0.96);
});
test('acceleration is not above the grip', () => {
  const s = make({}, -4.5, 2.2); s.drive({ x: 1 }); let v0 = s.speed, t0 = s.t; run(s, 0.25); const a = (s.speed - v0) / (s.t - t0); console.log('first 0.25 s:', a.toFixed(1), 'm/s2');
  assert.ok(a < DEFAULTS.grip * 9.81 && a > 5);
});
test('turning in place stays in place and has the right speed', () => {
  const s = make({}, -4.5, 2.2); s.drive({ turn: 1 }); run(s, 1); const w = s.body.angvel().y * 180 / Math.PI, a = at(s); console.log('turn', w.toFixed(0), 'deg/s', a);
  assert.ok(Math.abs(w - 540) < 40); assert.ok(Math.hypot(a[0] + 177.2, a[2] - 86.6) < 4);
});
test('left turn is a left turn, and field driving ignores the heading', () => {
  const s = make({}, -4.5, 2.2, Math.PI / 2); const a = at(s); s.drive({ x: 1, turn: 0 }); run(s, 0.6); const b = at(s);
  assert.ok(b[0] - a[0] > 30 && Math.abs(b[2] - a[2]) < 5, `${a} ${b}`);
  const q = make({}, -4.5, 2.2); q.drive({ turn: 0.5 }); run(q, 0.3); assert.ok(q.heading > 0.2);
});
test('stops short', () => { const s = make({}, -5, 2.2); s.drive({ x: 1 }); run(s, 0.8); s.drive({ x: 0 }); const a = at(s), v = s.speed; run(s, 1); const b = at(s); console.log('stop from', (v / FT).toFixed(1), 'ft/s in', (b[0] - a[0]).toFixed(0), 'in'); assert.ok(s.speed < 0.05); assert.ok(b[0] - a[0] < 90); });
for (const [name, x, z, cmd] of [['guardrail', 0.5, 2.6, { z: 1 }], ['alliance wall', -5, 0, { x: -1 }], ['loading station', -5, 3.42, { x: -1 }], ['cargo ship front', -5, 0, { x: 1 }], ['cargo ship side', -1, 2, { z: -1 }], ['rocket', -96 * IN, 1.5, { z: 1 }]])
  test('does not go through: ' + name, () => {
    const s = make({}, x, z); s.drive({ x: 0, z: 0, ...cmd }); let most = 0; run(s, 2.5, q => { most = Math.max(most, q.accel); }); const p = at(s); console.log(name, 'rests at', p, 'heading', (s.heading * 57.3).toFixed(0), 'up', s.upright);
    assert.ok(Math.abs(p[0]) < HALF_L && Math.abs(p[2]) < HALF_W && s.upright && p[1] < 26);
  });
test('slides along a wall', () => { const s = make({}, -0.9, -3.4); s.drive({ x: 1, z: -1 }); run(s, 0.3); const a = at(s); run(s, 1); const b = at(s); console.log('along the guardrail', ((b[0] - a[0]) / 12).toFixed(1), 'ft/s'); assert.ok(b[0] - a[0] > 40); });
test('drives up HAB level 1 and off again', () => {
  const s = make({}, -HALF_L * IN + 125 * IN, 0); s.drive({ x: -0.4 }); let high = 0; run(s, 1.6, q => { high = Math.max(high, q.body.translation().y); }); const a = at(s); s.drive({ x: 0.5 }); run(s, 1.5); const b = at(s); console.log('HAB 1', a, 'then', b, 'highest', (high / IN).toFixed(1));
  assert.ok(a[1] > 2.4 && a[1] < 4 && b[1] < 0.5 && s.upright);
});
test('drops off HAB level 2', () => { const s = make({}, -HALF_L * IN + 24 * IN, 44 * IN); s.reset(-HALF_L * IN + 22 * IN, 44 * IN); s.body.setTranslation({ x: -HALF_L * IN + 22 * IN, y: 9.2 * IN, z: 44 * IN }, true); run(s, 0.4); const a = at(s); s.drive({ x: 0.6 }); run(s, 2); const b = at(s); console.log('HAB 2', a, 'then', b); assert.ok(Math.abs(a[1] - 9) < 0.5 && b[1] < 0.5 && s.upright); });
test('crosses the cable protector', () => { const s = make({}, -0.95, 2.6); s.drive({ x: 0.6 }); let high = 0; run(s, 0.9, q => { high = Math.max(high, q.body.translation().y); }); const b = at(s); console.log('cable', b, 'highest', (high / IN).toFixed(2)); assert.ok(b[0] > 25 && s.upright && high / IN < 4); });
test('tank: speeds of the binder in both gears, turns, and does not strafe', () => {
  for (const [gear, want] of [[true, 13.5], [false, 8.32]]) { const s = make({ drive: 'tank' }, -4.5, 2.2); s.gear = gear; s.drive({ x: 1 }); let top = 0; run(s, 1.3, q => { top = Math.max(top, q.speed); }); console.log('tank', want, 'free, reached', (top / FT).toFixed(1)); assert.ok(top / FT > want * 0.85 && top / FT < want); }
  const s = make({ drive: 'tank' }, -4.5, 2.2); s.drive({ turn: 0.6 }); run(s, 1); console.log('tank turn', (s.body.angvel().y * 57.3).toFixed(0), 'deg/s'); assert.ok(s.body.angvel().y > 1.5);
  const q = make({ drive: 'tank' }, -4.5, 2.2), a = at(q); q.drive({ z: 1 }); run(q, 1); assert.ok(Math.abs(at(q)[2] - a[2]) < 1);
});
test('speed of the simulation', () => { const s = make(); s.drive({ x: 0.2, turn: 0.3 }); const t = performance.now(); run(s, 5); const ms = (performance.now() - t) / 5; console.log('1 s of driving costs', ms.toFixed(0), 'ms'); assert.ok(ms < 400); });
