// The same tasks for every robot of a team. bots.test.js has the ported ones. ROBOT=1323 node --test test/robots.test.js runs one of them.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, DT, normal } from '../src/drive.js'; import { Game } from '../src/game.js'; import { ROBOTS } from '../src/robots.js'; import { IN, HALF_L } from '../src/field.js';
await RAPIER.init();
const make = (spec, side = 'blue') => { const g = new Game(new DriveSim(RAPIER, {}, spec), side); g.sim.reset(); return g; };
const run = (g, s, f) => { for (let i = 0; i < s / DT; i++) { f?.(); g.step(); } };
const empty = g => { if (g.held) g.put(g.held, 'none', [0, -5, 0]); g.held = null; };
const hold = (g, list) => { empty(g); g.take(g.free(list)); g.setPose('stow'); run(g, 0.5); };
const cover = g => { for (const b of g.bays) { if (b.ball) { g.put(b.ball, 'none', [0, -5, 0]); b.ball = null; } if (!b.panel) g.hang(g.free(g.panels), b, true); } g.tally(); return g; };
const pos = b => { const p = b.body.translation(); return [p.x, p.y, p.z].map(v => Math.round(v / IN)); };
/** Drives straight at a goal like a driver does: only the forward stick, a little beside the middle and a little turned. Shoots when it says Ready. */
const attack = (g, at, n, key, side, off, back) => {
  const dir = Math.atan2(n[2], -n[0]) + (back ? Math.PI : 0) - (g.spec.plane && key !== 'load' ? Math.PI / 2 : 0) + (g.spec.rear && g.held?.kind !== 'cargo' ? Math.PI : 0);
  g.sim.reset((at[0] + n[0] * 58 - n[2] * off) * IN, (at[2] + n[2] * 58 + n[0] * off) * IN, dir + 0.12); g.setPose(key); let t = 0, steady = 0; const v = 0.2;
  run(g, 0.9, () => g.sim.drive({ x: 0, z: 0 }));
  while (t < 3 && steady < 0.05) { const h = g.sim.heading, f = Math.sign(Math.cos(h) * -n[0] + Math.sin(h) * n[2]) || 1; g.sim.drive(g.sim.tank ? { x: f * v, z: 0 } : { x: -n[0] * v, z: -n[2] * v }); g.step(); t += DT; steady = g.ready ? steady + DT : 0; if (key === 'hload' || key === 'load') steady = g.held ? 1 : 0; }
  return steady > 0;
};
const where = g => `robot ${pos({ body: g.sim.body }).join(' ')} heading ${(g.sim.heading * 57.3).toFixed(0)} plate ${g.world(g.reach().plate).map(v => Math.round(v / IN)).join(' ')} ball ${g.world(g.reach().hold).map(v => Math.round(v / IN)).join(' ')} lift ${g.j.lift.at.toFixed(0)}`;

for (const spec of ROBOTS.filter(r => !r.rig)) {
  if (process.env.ROBOT && !process.env.ROBOT.split(',').includes(spec.id)) continue;
  const ends = spec.flip ? [false, true] : [false];
  for (const [kind, twin] of [['cargo', k => k], ['panel', k => ({ r1: 'h1', r2: 'h2', r3: 'h3', ship: 'hship' })[k]]]) for (const key of ['r1', 'r2', 'r3', 'ship']) {
    const level = { r1: 1, r2: 2, r3: 3, ship: 'ship' }[key], can = !!spec.poses[twin(key)];
    test(`${spec.id} ${kind} ${key}${can ? '' : ' is out of reach'}`, () => {
      if (!can) { const g = make(spec); hold(g, kind === 'cargo' ? g.balls : g.panels); g.setPose(key); assert.equal(g.pose, 'stow'); assert.match(g.event.text, /reach/); return; }
      let good = 0, all = 0; const bad = [];
      for (const side of ['blue', 'red']) for (const back of ends) { const list = g => kind === 'cargo' ? g.ports.filter(p => p.side === side && p.level === level) : g.bays.filter(b => b.side === side && b.level === level), n = list(make(spec, side)).length;
        for (let i = 0; i < n; i += kind === 'cargo' && n > 2 ? 3 : n > 4 ? 2 : 1) for (const off of [-4, 3]) {
          const g = make(spec, side); if (kind === 'cargo') cover(g); hold(g, kind === 'cargo' ? g.balls : g.panels); const p = list(g)[i], ready = attack(g, p.at, p.n, key, side, off, back), before = g.score[side]; const w = where(g); g.shoot(); run(g, 0.9); all++;
          if (ready && g.score[side] - before === (kind === 'cargo' ? 3 : level === 'ship' ? 5 : 2)) good++; else bad.push(`${side} ${i} off ${off} ${back ? 'other end' : ''} ready ${ready} points ${g.score[side] - before} goal ${p.at.map(Math.round).join(' ')} ${w}`);
        } }
      console.log(spec.id, kind, key, good, 'of', all); if (bad.length) console.log('   ' + bad.slice(0, 3).join('\n   ')); assert.ok(good >= all * 0.9);
    });
  }
  test(`${spec.id} takes cargo from the floor`, () => { for (const a of [0, 2]) { const g = make(spec); empty(g); g.sim.reset(-4, -1.8, a); const s = spec.mouth && spec.mouth[0] < 0 ? -1 : 1, b = g.free(g.balls), d = 42 * s; g.put(b, 'field', [-4 + d * Math.cos(a) * IN, 6.6 * IN, -1.8 - d * Math.sin(a) * IN]); g.intake(true); run(g, 0.7); g.sim.drive({ x: 0.4 * s, z: 0, robot: true }); run(g, 1.2); assert.ok(g.caught, 'the controller shakes'); assert.equal(g.held, b); g.intake(false); g.sim.drive({ x: 0, z: 0 }); run(g, 1.5); assert.equal(g.pose, 'stow'); g.setPose('r1'); assert.equal(g.pose, 'r1'); } });
  test(`${spec.id} gets cargo at the station`, () => { for (const side of ['blue', 'red']) for (const z of [-1, 1]) { const k = side === 'blue' ? 1 : -1, g = make(spec, side); empty(g); const at = [-k * HALF_L, 0, z * 135.1], n = [k, 0, 0];
    if (spec.poses.load) attack(g, at, n, 'load', side, 2); else { const s = spec.mouth[0] < 0 ? -1 : 1; g.sim.reset(k * (-HALF_L + 62) * IN, z * 134 * IN, (k > 0 ? Math.PI : 0) + (s < 0 ? Math.PI : 0)); g.intake(true); run(g, 3, () => { if (!g.held) g.sim.drive({ x: 0.15 * s, z: 0, robot: true }); }); }
    assert.ok(g.caught, 'the controller shakes'); assert.equal(g.held?.kind, 'cargo', `${side} ${z} ${where(g)} ${g.balls.filter(b => b.where === 'field' && b.pile === null).map(pos).join(' | ')}`); } });
  test(`${spec.id} takes panels from the station`, () => { for (const side of ['blue', 'red']) for (const z of [-1, 1]) for (const back of ends) { const k = side === 'blue' ? 1 : -1, g = make(spec, side); empty(g); attack(g, [-k * HALF_L, 0, z * 135.1], [k, 0, 0], 'hload', side, 3, back); assert.ok(g.caught, 'the controller shakes'); assert.equal(g.held?.kind, 'panel', `${side} ${z} ${back} ${where(g)}`); } });
  test(`${spec.id} ${spec.disc ? 'takes' : 'does not take'} panels from the floor`, () => { for (const mode of [true, false]) { const g = make(spec); empty(g); g.setMode(mode); g.sim.reset(-4, -1.8, 0); const s = spec.disc?.[0] < 0 ? -1 : 1, p = g.free(g.panels); g.put(p, 'field', [-4 + s * 45 * IN, 0.01, -1.8]); g.intake(true); g.sim.drive({ x: 0.3 * s, z: 0, robot: true }); run(g, 1.3); assert.equal(g.held === p, !!spec.disc && mode); } });
  test(`${spec.id} stays in hatch panel mode until it is turned off`, () => { for (const side of ['blue', 'red']) for (const z of [-1, 1]) {
    const k = side === 'blue' ? 1 : -1, g = make(spec, side), at = [-k * HALF_L, 0, z * 135.1], n = [k, 0, 0], come = () => attack(g, at, n, 'stow', side, 2), drive = () => { const t = g.t + 3; while (g.t < t && !g.held) { const h = g.sim.heading, f = Math.sign(Math.cos(h) * -k); g.sim.drive(g.sim.tank ? { x: f * 0.2, z: 0 } : { x: -k * 0.2, z: 0 }); g.step(); } };
    empty(g); g.setMode(true); for (let i = 0; i < 2; i++) { come(); if (!g.held) drive(); assert.ok(g.caught, 'the controller shakes'); assert.equal(g.held?.kind, 'panel', `${side} ${z} round ${i} ${g.pose} ${where(g)}`); g.setPose('h1'); g.sim.reset(k * -4, 0, 0); run(g, 0.8); g.shoot(); run(g, 0.8); assert.equal(g.held, null); assert.equal(g.pose, 'stow'); assert.ok(g.hatch); }
    const b = g.free(g.balls), s = spec.mouth?.[0] < 0 ? -1 : 1; g.sim.reset(-3.9, -1.8, 0); g.put(b, 'field', [-3.9 + s * 45 * IN, 6.6 * IN, -1.8]); g.intake(true); g.sim.drive({ x: 0.3 * s, z: 0, robot: true }); run(g, 1); assert.equal(g.held, null, 'no cargo in this mode'); g.intake(false);
    g.setMode(false); come(); drive(); assert.equal(g.held, null, 'mode off'); assert.equal(g.pose, 'stow');
  } });
  test(`${spec.id} stow keeps the arm down at the station`, () => { const g = make(spec); empty(g); g.setMode(true); g.sim.reset((-HALF_L + 90) * IN, 135.1 * IN, Math.PI); run(g, 0.3); assert.equal(g.pose, 'hload'); g.choose('stow'); run(g, 1); assert.equal(g.pose, 'stow'); g.sim.reset(0, 0, 0); run(g, 0.1); g.sim.reset((-HALF_L + 90) * IN, 135.1 * IN, Math.PI); run(g, 0.3); assert.equal(g.pose, 'hload'); });
  test(`${spec.id} the same height again puts the arm down`, () => { for (const kind of ['balls', 'panels']) { const g = make(spec); empty(g); g.take(g.free(g[kind])); for (const name of ['r1', 'r2', 'ship']) { if (!g.poses[name] || kind === 'panels' && !g.poses[{ r1: 'h1', r2: 'h2', ship: 'hship' }[name]]) continue; g.choose(g.toggle(name)); run(g, 0.2); assert.notEqual(g.pose, 'stow'); g.choose(g.toggle(name)); run(g, 0.2); assert.equal(g.pose, 'stow'); } } });
  test(`${spec.id} intake mode picks the floor or the station for cargo`, () => { const g = make(spec), there = spec.poses.load ? 'load' : 'floor'; empty(g); g.sim.reset(0, -1.8, 0); g.intake(true); assert.equal(g.pose, 'floor'); g.setMode(false, true); g.intake(true); assert.equal(g.pose, there); g.intake(false); assert.equal(g.pose, 'stow'); g.intake(true); assert.equal(g.pose, there); g.setMode(true, true); assert.equal(g.pose, 'hload'); });
  test(`${spec.id} drives as fast as its source says`, () => { const g = make(spec), top = g.sim.motor().free / 0.3048, real = { 1323: 12.5, 2910: 12, 3647: 16.4, 971: 16.1, 2767: 12 }[spec.id]; console.log(spec.id, 'free speed', top.toFixed(1), 'ft/s', real ? `source ${real}` : ''); if (real) assert.ok(Math.abs(top - real) < 1); });
}
