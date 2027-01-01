// Cones and cubes. node --conditions=game2023 --test games/2023/test/pieces.test.js
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, makeWorld, DT } from '../../../src/drive.js'; import { ROBOTS } from '#game/robots.js'; import { IN, NODES, STATIONS } from '#game/field.js'; import { makePiece, air, fly, lands, rest, lying, tip, CONE, CUBE } from '../pieces.js'; import { Balance } from '../balance.js';
await RAPIER.init(); const D = 180 / Math.PI, H = CONE.tall / 2, near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m ?? ''} ${a} is not ${b} +- ${e}`);
const turn = (ax, a) => { const s = Math.sin(a / D / 2), n = Math.hypot(...ax); return { x: ax[0] / n * s, y: ax[1] / n * s, z: ax[2] / n * s, w: Math.cos(a / D / 2) }; }, o3 = v => ({ x: v[0], y: v[1], z: v[2] });
/** p in inches, v in m/s, w in rad/s. */
const put = (world, kind, p, q = turn([0, 1, 0], 0), v = [0, 0, 0], w = [0, 0, 0]) => { const c = makePiece(RAPIER, world, kind, 0), b = c.body; c.where = 'field'; b.setEnabled(true); b.setTranslation(o3(p.map(n => n * IN)), true); b.setRotation(q, true); b.setLinvel(o3(v), true); b.setAngvel(o3(w), true); return c; };
const at = c => { const p = c.body.translation(); return [p.x / IN, p.y / IN, p.z / IN]; }, run = (w, list, t, each) => { for (let i = 0; i < t / DT; i++) { for (const c of list) air(c, DT); w.step(); if (each?.(i * DT) === true) return true; } return false; };
/** Takes a piece out of the world and keeps its last state. */
const off = c => { const b = c.body, k = { asleep: b.isSleeping() }; for (const f of ['translation', 'rotation', 'linvel', 'angvel']) { const o = { ...b[f]() }; k[f] = () => o; } world.removeRigidBody(b); c.body = k; };
const world = makeWorld(RAPIER), one = (kind, t, ...how) => { const c = put(world, kind, ...how); run(world, [c], t); off(c); return c; };

test('a standing cone stays up, a pushed one falls', () => {
  const c = put(world, 'cone', [0, H + 0.02, 40]); run(world, [c], 20); near(at(c)[0], 0, 0.1); near(at(c)[1], H, 0.1); assert.equal(lying(c), 'up'); assert.ok(c.body.isSleeping(), 'it sleeps, so it costs nothing'); off(c);
  const falls = a => { const c = put(world, 'cone', [0, H + 2.2, 40], turn([0, 0, 1], -a)); run(world, [c], 4); const l = lying(c), y = at(c)[1], t = tip(c); off(c); if (l === 'side') { near(y, 2.5, 0.3); assert.ok(t[0] > 0.9, 'the tip points where it fell'); } return l; };
  assert.equal(falls(10), 'up'); assert.equal(falls(25), 'up'); assert.equal(falls(55), 'side'); assert.equal(falls(80), 'side'); // it tips over at atan(4.19 / 4.06) = 46 degrees
  const hit = v => { const c = put(world, 'cone', [0, H + 0.02, 40]); run(world, [c], 0.1); c.body.applyImpulseAtPoint({ x: v * CONE.mass, y: 0, z: 0 }, { x: 0, y: 11 * IN, z: 40 * IN }, true); run(world, [c], 4); off(c); return lying(c); }; const tips = [0.2, 0.4, 0.8].map(hit); console.log('pushed at the top with 0.2, 0.4, 0.8 m/s:', tips.join(' ')); assert.equal(tips[0], 'up'); assert.equal(tips[2], 'side');
});
test('a tilted cone wobbles for a moment', () => { const c = put(world, 'cone', [0, H + 1.8, 40], turn([0, 0, 1], -25)); let signs = 0, last = 0, end = 0; run(world, [c], 5, t => { const w = c.body.angvel().z; if (Math.abs(w) > 0.15) { if (Math.sign(w) !== last) signs++, last = Math.sign(w); end = t; } }); off(c); console.log('wobble: changes direction', signs, 'times,', end.toFixed(2), 's'); assert.ok(signs >= 2 && end > 0.3 && end < 2.5); });
test('a lying cone that gets a push rolls in a curve around its tip', () => {
  const c = put(world, 'cone', [0, 2.7, 0], turn([0, 0, 1], -76)); run(world, [c], 1); assert.equal(lying(c), 'side'); const a = at(c), t0 = tip(c), end = (s, k) => at(c)[k] + 0;
  c.body.setLinvel({ x: 0, y: 0, z: 2 }, true); c.body.setAngvel({ x: 20, y: -6, z: 0 }, true); let spin = 0; run(world, [c], 3, () => { const w = c.body.angvel(), t = tip(c); spin += (w.x * t[0] + w.z * t[1]) * DT; }); const b = at(c), t1 = tip(c), bend = Math.atan2(t0[0] * t1[1] - t0[1] * t1[0], t0[0] * t1[0] + t0[1] * t1[1]) * D, far = Math.hypot(b[0] - a[0], b[2] - a[2]); off(c);
  console.log('rolls', far.toFixed(0), 'in, turns', bend.toFixed(0), 'degrees around its tip,', (spin * D).toFixed(0), 'about its axis'); assert.ok(far > 6 && far < 60 && bend < -20 && Math.abs(spin * D) > 80, 'rolls and bends to the tip'); assert.equal(lying(c), 'side');
});
test('a cube falls no faster than its terminal speed, bounces softly and stops soon', () => {
  const c = put(world, 'cube', [0, 400, 40]); let fast = 0, top = 0, hit = false; run(world, [c], 8, () => { const v = c.body.linvel().y; fast = Math.max(fast, -v); if (v > 0) hit = true; if (hit) top = Math.max(top, at(c)[1]); }); off(c);
  console.log('terminal speed', CUBE.terminal.toFixed(2), 'm/s, reached', fast.toFixed(2), 'bounces to', (top - CUBE.size / 2).toFixed(0), 'in'); near(fast, CUBE.terminal, 0.1); near(CUBE.terminal, 5, 0.3); assert.ok(top > 8 && top < 30); near(at(c)[1], CUBE.size / 2, 0.2);
  const s = one('cube', 5, [-100, 4.8, 90], undefined, [3, 0, 0]); assert.ok(at(s)[0] + 100 < 60 && at(s)[0] + 100 > 8, `slides ${at(s)[0] + 100}`); assert.ok(Math.hypot(...Object.values(s.body.linvel())) < 0.05);
});
test('fly() gives the same path as the world', () => { for (const kind of ['cube', 'cone']) { const c = put(world, kind, [0, 30, 40], undefined, [2, 4, 1]), p = [0, 30, 40].map(v => v * IN), v = [2, 4, 1]; run(world, [c], 0.6, () => { fly(kind, p, v, DT); }); const a = at(c); off(c); near(Math.hypot(a[0] - p[0] / IN, a[1] - p[1] / IN, a[2] - p[2] / IN), 0, 1, kind); } });

/** Drops a piece at a node as the game does: as soon as lands() says so it is put at rest(). Returns the piece if it stayed. */
const drop = (node, kind, d, q, v, n = 0, t = 2.5) => { const c = put(world, kind, node.at.map((a, i) => a + d[i]), q, v); let got = null; run(world, [c], t, () => { if (lands(node, c, n)) { got = rest(node, c, n); got.miss = Math.hypot(...got.p.map((a, i) => a / IN - at(c)[i])); return true; } }); off(c); return got && { got, c }; };
const poles = NODES.filter(n => n.kind === 'cone'), shelves = NODES.filter(n => n.kind === 'cube');
test('a cone dropped over a pole stays, on every pole', () => {
  for (const n of poles) { const r = drop(n, 'cone', [0, H + 3, 0]); assert.ok(r, `node ${n.i}`); const base = r.got.p[1] / IN - H; near(base, n.at[1] - CONE.sit, 0.01); assert.ok(r.got.miss < 13, `jumps ${r.got.miss}`); }
  const n = poles[3]; for (const [x, z] of [[2, 0], [-2, 0], [0, 2], [1.4, -1.4]]) assert.ok(drop(n, 'cone', [x, H + 3, z]), `${x} ${z} beside the pole`);
  assert.ok(drop(n, 'cone', [0, H + 3, 0], turn([1, 0, 0], 15)), 'tilted 15 degrees'); assert.ok(drop(n, 'cone', [-0.5, H + 2, 0], undefined, [0.5, 0, 0]), 'from a robot that still rolls a little');
});
test('a cone that misses the pole falls down', () => {
  const n = poles[3]; for (const d of [[3, H + 3, 0], [-3, H + 3, 0], [0, H + 3, 3], [5, H + 3, 0]]) { assert.equal(drop(n, 'cone', d), null, `${d}`); const c = one('cone', 5, n.at.map((a, i) => a + d[i])); assert.ok(at(c)[1] < n.at[1] - 3, `it does not stand on the pole: ${at(c)}`); }
  assert.equal(drop(n, 'cone', [0, H + 3, 0], turn([1, 0, 0], 50)), null, 'too tilted'); assert.equal(drop(n, 'cone', [0, H + 3, 0], turn([1, 0, 0], 180)), null, 'tip down');
  for (const x of [-20, -12, -6]) assert.equal(drop(n, 'cone', [-Math.sign(n.n[0]) * x * -1, H + 4, 0], undefined, [-n.n[0] * 3.5, 0, 0]), null, 'thrown fast over the node'); assert.equal(drop(n, 'cube', [0, 10, 0]), null, 'a cube does not hold on a pole');
});
test('a second cone nests on the first', () => { const n = poles[3], r = drop(n, 'cone', [0, CONE.tall - CONE.sit + H + 3, 0], undefined, undefined, 1); assert.ok(r); near(r.got.p[1] / IN - H, n.at[1] - CONE.sit + CONE.nest, 0.01); });
test('a cube dropped on a shelf stays there, on every shelf, a cone never counts there', () => {
  for (const n of shelves) for (const d of [[0, 12, 0], [n.n[0] * 3, 10, 3]]) { const r = drop(n, 'cube', d, turn([1, 1, 0], 20), [-n.n[0] * 0.5, 0, 0], 0, 4); assert.ok(r, `node ${n.i} ${d}`); near(r.got.p[1] / IN - n.at[1], CUBE.size / 2, 1); assert.ok(r.got.miss < 1); }
  const n = shelves[0]; assert.equal(drop(n, 'cone', [0, 10, 0], undefined, undefined, 0, 4), null); assert.equal(drop(n, 'cube', [n.n[0] * 22, 10, 0], undefined, undefined, 0, 4), null, 'beside the shelf');
  const low = put(world, 'cube', [n.at[0], n.at[1] + 5, n.at[2]]), up = put(world, 'cube', [n.at[0], n.at[1] + 15, n.at[2]]); run(world, [low, up], 3); assert.ok(lands(n, low, 0)); console.log('second cube on a shelf:', lands(n, up, 1) ? 'stays on the first' : 'falls off', at(up).map(v => v.toFixed(1)).join(' ')); for (const c of [low, up]) off(c);
});
test('a hybrid node takes both kinds, any way up', () => {
  for (const n of NODES.filter(n => n.kind === 'hybrid')) { assert.ok(drop(n, 'cone', [0, 8, 0], undefined, undefined, 0, 5), `cone ${n.i}`); assert.ok(drop(n, 'cube', [0, 8, 0], undefined, undefined, 0, 5), `cube ${n.i}`); }
  const n = NODES[3], r = drop(n, 'cone', [0, 5, 0], turn([1, 0, 0], 85), undefined, 0, 5); assert.ok(r); assert.ok(Math.abs(r.got.p[1] / IN - 2.5) < 1, 'it stays as it lies'); assert.ok(!lands(n, put(makeWorld(RAPIER), 'cone', [n.at[0], 9, n.at[2]])), 'let go in the air: not yet'); assert.equal(drop(n, 'cone', [n.n[0] * 25, 7, 0], undefined, undefined, 0, 3), null, 'in front of the grid');
  const far = rest(n, { kind: 'cone', body: { translation: () => ({ x: 0, y: -5, z: 0 }), rotation: () => ({ x: 0, y: 0, z: 0, w: 1 }) } }, 0); near(far.p[1] / IN, H, 0.01); near(far.p[0] / IN, n.at[0], 0.01);
});
test('a robot pushes pieces and does not launch them', () => {
  let bad = []; for (const drive of ['swerve', 'tank']) for (const kind of ['cone', 'cube', 'lying', 'tip', 'across']) for (const z of [0, 6, 12]) for (const v of [0.4, 1]) {
    const w = makeWorld(RAPIER), s = new DriveSim(RAPIER, { drive }, ROBOTS[0], w), q = { lying: turn([0, 0, 1], -76), tip: turn([0, 0, 1], 76), across: turn([1, 0, 0], 76) }[kind], c = put(w, kind === 'cube' ? 'cube' : 'cone', [0, q ? 3 : kind === 'cube' ? 4.8 : H + 0.02, 60 + z], q); s.reset(-70 * IN, 60 * IN, 0); s.drive({ x: v, z: 0, turn: 0, robot: true }); let high = 0, fast = 0, lift = 0;
    run(w, [c], 1.8 / v ** 0.5, () => { s.push(); high = Math.max(high, at(c)[1]); fast = Math.max(fast, Math.hypot(...Object.values(c.body.linvel()))); lift = Math.max(lift, s.body.translation().y / IN); s.after(); }); const top = s.top * v; if (high > 18 || fast > top * 1.8 + 0.8 || lift > 5 || !s.upright) bad.push(`${drive} ${kind} ${z} ${v}: high ${high.toFixed(0)} in, ${fast.toFixed(1)} m/s (robot ${top.toFixed(1)}), robot lifts ${lift.toFixed(1)}`);
  } assert.deepEqual(bad, []);
});
const full = (pieces = 20, stations = 2, robots = 6) => {
  const w = makeWorld(RAPIER), b = STATIONS.slice(0, stations).map(s => new Balance(RAPIER, w, s)), list = []; for (let i = 0; i < pieces; i++) list.push(put(w, i % 2 ? 'cone' : 'cube', [-100 + (i % 7) * 33, 7, -40 + Math.floor(i / 7) * 45]));
  const sims = []; for (let i = 0; i < robots; i++) { const s = new DriveSim(RAPIER, { drive: i % 3 ? 'swerve' : 'tank' }, ROBOTS[i % ROBOTS.length], w); s.reset((i % 2 ? 1 : -1) * 55 * IN, (-20 + i * 24) * IN, i); sims.push(s); }
  let seed = 11, next = 0, t = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return { w, b, list, sims, step() { if (t >= next) { next = t + 0.5; for (const s of sims) { const p = s.body.translation(); s.drive({ x: Math.abs(p.x) > 5.5 ? -Math.sign(p.x) : rnd() * 2 - 1, z: Math.abs(p.z) > 3.2 ? -Math.sign(p.z) : rnd() * 2 - 1, turn: rnd() < 0.5 ? 0 : rnd() - 0.5 }); } } for (const x of b) x.before(); for (const c of list) air(c, DT); for (const s of sims) s.push(); w.step(); for (const s of sims) s.after(); for (const x of b) x.after(); t += DT; } };
};
test('60 s with 2 stations, 20 pieces and 6 robots: nothing explodes, and it is cheap', () => {
  const f = full(); let fast = 0, high = 0, up = 0; for (let i = 0; i < 400; i++) f.step(); const t0 = performance.now(); let n = 0;
  for (; n < 60 / DT; n++) { f.step(); if (n % 4 === 0) { for (const c of f.list) { const p = at(c), v = Math.hypot(...Object.values(c.body.linvel())); assert.ok(Number.isFinite(v)); if (Math.abs(p[0]) < 330 && Math.abs(p[2]) < 160 && p[1] > -1) fast = Math.max(fast, v), high = Math.max(high, p[1]); } for (const s of f.sims) up = Math.max(up, s.body.translation().y / IN); } }
  const ms = (performance.now() - t0) / n, out = f.list.filter(c => { const p = at(c); return Math.abs(p[0]) > 335 || Math.abs(p[2]) > 165 || p[1] < -2; }).length;
  console.log(`per step ${ms.toFixed(3)} ms of ${(DT * 1000).toFixed(2)}, one match takes ${(ms / DT / 10).toFixed(0)} % of a core. Fastest piece ${fast.toFixed(1)} m/s, highest ${high.toFixed(0)} in, highest robot ${up.toFixed(0)} in, pieces outside ${out}, robots upright ${f.sims.filter(s => s.upright).length}`);
  assert.ok(fast < 14 && high < 110 && up < 60); assert.ok(out < 6); assert.ok(ms < DT * 1000 * 0.6, `${ms} ms`);
});
