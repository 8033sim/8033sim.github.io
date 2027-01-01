// The charge station with robots on it. node --conditions=game2023 --test games/2023/test/balance.test.js
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, makeWorld, DT } from '../../../src/drive.js'; import { ROBOTS } from '#game/robots.js'; import { IN, STATIONS } from '#game/field.js'; import { Balance, shape, DECK } from '../balance.js';
await RAPIER.init(); const D = 180 / Math.PI, near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m ?? ''} ${a} is not ${b} +- ${e}`);
/** One station with robots at [x, z, heading] in inches from its middle. */
const scene = (list = [], { side = 0, set = {}, pick = ROBOTS[0] } = {}) => {
  const w = makeWorld(RAPIER), b = new Balance(RAPIER, w, STATIONS[side]), sims = list.map(([x, z, h = 0]) => { const s = new DriveSim(RAPIER, set, pick, w); s.reset(b.at[0] + x * IN, b.at[1] + z * IN, h); return s; }), o = { w, b, sims, t: 0, worst: 0 };
  o.at = s => { const p = s.body.translation(); return [(p.x - b.at[0]) / IN, p.y / IN, (p.z - b.at[1]) / IN]; };
  o.run = (time, each) => { for (const end = o.t + time; o.t < end - 1e-9; o.t += DT) { if (each?.(o) === true) return true; b.before(); for (const s of sims) s.push(); w.step(); b.after(); for (const s of sims) { s.after(); o.worst = Math.max(o.worst, s.body.linvel().y); } } return false; };
  return o;
};
const go = (s, x) => s.drive(s.tank ? { x: x * Math.sign(Math.cos(s.heading)), z: 0, turn: 0, robot: true } : { x, z: 0, turn: 0, robot: false });

test('sizes of the manual: level, highest edge, ramp angles', () => {
  const edge = a => { const [x, y, t] = shape(a / D)[0]; return y / IN + Math.sin(t) * DECK.half[0] + Math.cos(t) * DECK.top; }, steep = a => { const s = shape(a / D); return [s[1][2], -s[2][2]].map(v => v * D + Math.asin(8.73 / Math.hypot(12.5, 8.73)) * D); };
  near(edge(0), 9.125, 0.01); near(edge(15), 16, 0.15); near(steep(0)[0], 34.25, 1); const [low, high] = steep(15); near(low, 11, 1); near(high, 71.5, 0.5);
});
test('an empty station rests level, and comes back from both ends', () => {
  for (const k of [-1, 1]) { const o = scene(); o.run(0.5); near(o.b.angle * D, 0, 0.1); o.b.place(k * 15 / D, 0); o.run(4, () => o.b.level); console.log('empty: level after', o.t.toFixed(2) - 0.5, 's'); assert.ok(o.t < 2.5 && o.t > 0.8); o.run(3); near(o.b.angle * D, 0, 0.2); near(o.b.rate, 0, 0.02); }
});
for (const drive of ['swerve', 'tank']) test(`${drive}: drives up from both sides and off again, and tilts the deck`, () => {
  for (const side of [0, 1]) for (const k of [-1, 1]) for (const v of [0.3, 0.6]) {
    const o = scene([[k * 80, 5, k > 0 ? Math.PI : 0]], { side, set: { drive } }), s = o.sims[0]; o.run(0.3); let most = 0, docked = false; go(s, -k * v);
    const over = o.run(8, () => { most = Math.max(most, k * -o.b.angle * D); docked ||= o.b.holds(s).docked; return -k * o.at(s)[0] > 62; });
    assert.ok(over, `${side} ${k} ${v} stops at ${o.at(s)}`); assert.ok(docked); assert.ok(most > (v < 0.5 ? 12.5 : 7) && most < 16, `tilts ${most}`); assert.ok(s.upright); go(s, 0); o.run(4); near(o.b.angle * D, 0, 0.3, 'level after it left');
  }
});
/** What a careful driver does: up the ramp, then slowly to the high side while the deck is not level, and stop as soon as it moves. */
const careful = (o, s, k) => { const a = o.b.angle * D, x = o.at(s)[0]; if (!s.up1) { if (-k * x > -14) s.up1 = true; return go(s, -k * 0.35); } go(s, Math.abs(a) < 2.3 || a * o.b.rate < -0.5 ? 0 : Math.sign(a) * 0.1); };
for (const drive of ['swerve', 'tank']) test(`${drive}: a simple controller balances within about 10 s`, () => {
  for (const k of [-1, 1]) for (const z of [0, 30]) {
    const o = scene([[k * 70, z, k > 0 ? Math.PI : 0]], { set: { drive } }), s = o.sims[0]; o.run(0.3); let since = 0;
    const done = o.run(12, () => { careful(o, s, k); if (!o.b.level || !o.b.holds(s).docked) since = o.t; return o.t - since > 1.5; }); console.log(drive, 'level for good after', (since - 0.3).toFixed(1), 's at', o.at(s).map(v => v.toFixed(1)).join(' ')); assert.ok(done, `angle ${o.b.angle * D} at ${o.at(s)}`); assert.ok(since < 10.5);
    go(s, 0); o.run(5); assert.ok(o.b.level && o.b.holds(s).docked); near(o.at(s)[1], 9.1, 0.6);
  }
});
test('the weight decides: in the middle level, 10 in beside it the deck falls to that side', () => { for (const [x, want] of [[0, 0], [3, 0], [11, -15], [-11, 15]]) { const o = scene([[x, 0]]), s = o.sims[0]; s.reset(o.b.at[0] + x * IN, o.b.at[1], 0, 9.2 * IN); o.run(4); near(o.b.angle * D, want, 1.5, `robot at ${x}:`); near(o.at(s)[0], x, 2, 'it holds its place'); } });
test('two and three robots fit and are all docked', () => {
  for (const zs of [[-20, 20], [-32.5, 0, 32.5]]) { const pick = { ...ROBOTS[0], size: { l: 28, w: 25 } }, o = scene(zs.map(z => [0, z, 0]), { pick }); o.sims.forEach((s, i) => s.reset(o.b.at[0], o.b.at[1] + zs[i] * IN, 0, 9.3 * IN)); o.run(4); assert.ok(o.b.level, `${o.b.angle * D}`); for (const s of o.sims) assert.ok(o.b.holds(s).docked, `${o.at(s)}`); assert.ok(o.worst < 1); }
});
test('a second robot drives up when the first one has balanced. While the deck is down on the other side, the ramp is a wall', () => {
  const o = scene([[-70, -24], [-70, 24]]), [a, b] = o.sims; o.run(0.3); let since = 0; o.run(10, () => { careful(o, a, -1); if (!o.b.level || !o.b.holds(a).docked) since = o.t; return o.t - since > 1; }); go(a, 0); go(b, 0.4); const up = o.run(8, () => o.at(b)[0] > -4); go(b, 0); o.run(3); assert.ok(up, `${o.at(b)}`); for (const s of o.sims) assert.ok(s.upright && o.b.holds(s).docked, `${o.at(s)} ${o.b.angle * D}`);
  const e = scene([[14, -24], [-70, 24]]), [c, d] = e.sims; c.reset(e.b.at[0] + 14 * IN, e.b.at[1] - 24 * IN, 0, 9.3 * IN); e.run(2); assert.ok(e.b.angle * D < -13); go(d, 0.4); e.run(4); assert.ok(e.at(d)[0] < -38 && e.b.angle * D < -10, `${e.at(d)} ${e.b.angle * D}`);
});
test('holds: on the carpet, on the ramp, docked', () => {
  const o = scene([[-70, 0]]), s = o.sims[0]; o.run(0.5); assert.deepEqual(o.b.holds(s), { on: false, other: true, docked: false, by: [] });
  go(s, 0.3); const wheels = () => s.modules.filter(m => m.on?.isFixed()).length; let part = 0, wrong = 0; o.run(5, () => { const h = o.b.holds(s); if (h.on && wheels()) part++; if (h.docked && wheels()) wrong++; return o.at(s)[0] > 0; }); assert.ok(part > 30); assert.equal(wrong, 0); go(s, 0); o.run(1); assert.ok(o.b.holds(s).docked);
});
test('the short ends are closed by the guards', () => { for (const k of [-1, 1]) { const o = scene([[0, k * 72]]), s = o.sims[0]; o.run(0.3); s.drive({ x: 0, z: -k * 0.5, turn: 0, robot: false }); o.run(3); assert.ok(Math.abs(o.at(s)[2]) > 60, `${o.at(s)}`); assert.ok(!o.b.holds(s).docked); } });
test('network: small corrections move the deck softly, big ones at once', () => {
  const o = scene([[0, 0]]), s = o.sims[0]; s.reset(o.b.at[0], o.b.at[1], 0, 9.2 * IN); o.run(2); const y = o.at(s)[1]; let high = 0, fast = 0; for (let i = 0; i < 30; i++) { o.b.set((i % 2 ? 1 : -1) / D, 0); o.run(1 / 30, () => { high = Math.max(high, Math.abs(o.at(s)[1] - y)); fast = Math.max(fast, Math.abs(s.body.linvel().y)); }); } console.log('corrections of 1 degree: robot moves', high.toFixed(2), 'in, up speed', fast.toFixed(2), 'm/s'); assert.ok(high < 0.6 && fast < 0.3);
  const e = scene(); e.b.set(12 / D, 0); near(e.b.angle * D, 12, 0.01); assert.equal(e.b.parts().length, 3); const p = e.b.parts(); near(p[1].p[0], p[0].p[0] - Math.cos(12 / D) * 24.26 * IN, 0.02);
  const a = scene([[-10, 0]]), c = scene([[-10, 0]]); for (const o of [a, c]) o.sims[0].reset(o.b.at[0] - 10 * IN, o.b.at[1], 0, 9.3 * IN); // the server is ahead by 24 steps of history
  a.run(0.3); const was = [a.b.angle, a.b.rate]; a.run(0.1); c.run(0.4); a.b.set(...was, 24); near(a.b.off, 0, 1e-9); a.run(0.5); c.run(0.5); near(a.b.angle, c.b.angle, 1e-6, 'its own past needs no correction');
  const late = scene([[0, 0]]), r = late.sims[0]; r.reset(late.b.at[0], late.b.at[1], 0, 9.2 * IN); late.run(2); const b = late.b; let sum = 0; for (let i = 0; i < 6; i++) { const before = b.off; b.set(3 / D, 0, 24); sum += b.off - before; late.run(1 / 60); } near(sum * D, 3, 0.35, 'six late messages about one error correct it once');
});
test('hard driving over the station for 60 s: nothing explodes', () => {
  const o = scene([[-70, -30], [70, 30, 2], [-70, 30], [70, -30, 1]]); let seed = 5, far = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; let next = 0;
  o.run(60, () => { if (o.t >= next) { next = o.t + 0.7; for (const s of o.sims) { const [x, , z] = o.at(s); s.drive({ x: Math.abs(x) > 60 ? -Math.sign(x) : rnd() * 2 - 1, z: Math.abs(z) > 30 ? -Math.sign(z) * 0.6 : rnd() - 0.5, turn: rnd() < 0.6 ? 0 : rnd() - 0.5 }); } } far = Math.max(far, Math.abs(o.b.angle * D)); for (const s of o.sims) assert.ok(Number.isFinite(s.body.translation().x) && o.at(s)[1] < 50, `${o.at(s)}`); });
  console.log('most angle', far.toFixed(1), 'fastest up', o.worst.toFixed(1), 'm/s, still upright', o.sims.filter(s => s.upright).length); assert.ok(far < 18); assert.ok(o.worst < 4.5); for (const s of o.sims) s.body.setTranslation({ x: 0, y: 0.01, z: 0 }, true); o.run(0); });
