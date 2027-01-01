// The same tasks for every ported robot (bots/). ROBOT=a01,a07 node --test test/bots.test.js runs only these.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, DT } from '../src/drive.js'; import { Game } from '#game/game.js'; import { BOTS } from '#game/bots/index.js'; import { tool, values, carry, allowed } from '../src/rig.js'; import { IN, HALF_L } from '#game/field.js';
await RAPIER.init(); const D = Math.PI / 180, some = process.env.ROBOT?.split(',');
const make = (spec, side = 'blue') => { const g = new Game(new DriveSim(RAPIER, {}, spec), side); g.sim.reset(); g.setMode(false); return g; };
const run = (g, s, f) => { for (let i = 0; i < s / DT; i++) { f?.(); g.step(); } };
const empty = g => { if (g.held) g.put(g.held, 'none', [0, -5, 0]); g.held = null; };
const hold = (g, list) => { empty(g); g.take(g.free(list)); g.setPose('stow'); run(g, 0.4); };
const cover = g => { for (const b of g.bays) { if (b.ball) { g.put(b.ball, 'none', [0, -5, 0]); b.ball = null; } if (!b.panel) g.hang(g.free(g.panels), b, true); } g.tally(); return g; };
const where = g => { const p = g.me, r = g.reach(), i = v => v.map(q => Math.round(q / IN)).join(' '); return `robot ${i([p.x, p.y, p.z])} heading ${(g.sim.heading / D).toFixed(0)} plate ${i(g.world(r.plate))} ball ${i(g.world(r.hold))} pose ${g.pose} ${JSON.stringify(Object.fromEntries(Object.entries(g.j).map(([k, j]) => [k, +j.at.toFixed(1)])))}`; };
/** Drives slowly at a goal, with this side of the robot in front, a little beside the middle and a little turned. A tank that scores to its side is pushed there, like a driver who already stands beside the goal. */
const attack = (g, at, n, key, face, off) => {
  const { sim } = g, way = Math.atan2(n[2], -n[0]) - face * D, slide = sim.tank && face % 180; sim.reset((at[0] + n[0] * 56 - n[2] * off) * IN, (at[2] + n[2] * 56 + n[0] * off) * IN, way + (slide ? 0 : 0.1)); g.setPose(key); g.flip = Math.max(0, g.poses[key]?.ways.findIndex(w => w.face === face) ?? 0); let t = 0, steady = 0;
  run(g, 0.9, () => sim.drive({ x: 0, z: 0 }));
  while (t < 4 && steady < 0.05) { if (slide) { const p = sim.body.translation(), q = sim.body.rotation(); sim.body.setTranslation({ x: p.x - n[0] * 0.9 * DT, y: p.y, z: p.z - n[2] * 0.9 * DT }, true); sim.body.setRotation(q, true); sim.drive({ x: 0, z: 0 }); } else { const h = sim.heading, f = Math.sign(Math.cos(h) * -n[0] + Math.sin(h) * n[2]) || 1; sim.drive(sim.tank ? { x: f * 0.17, z: 0 } : { x: -n[0] * 0.2, z: -n[2] * 0.2 }); } g.step(); t += DT; steady = key === 'hload' || key === 'load' ? g.held ? 1 : 0 : g.ready ? steady + DT : 0; }
  return steady > 0;
};
const LEVEL = { r1: 1, r2: 2, r3: 3, ship: 'ship', h1: 1, h2: 2, h3: 3, hship: 'ship' };
for (const spec of BOTS) {
  if (some && !some.includes(spec.id)) continue; const { rig, poses } = spec, name = `${spec.id} ${spec.robot}`, faces = k => rig.turret ? [0] : [...new Set(poses[k].ways.map(w => w.face))];
  for (const key in LEVEL) if (poses[key]) test(`${name} scores: ${poses[key].name}`, () => {
    let good = 0, all = 0; const bad = [], panel = poses[key].panel, level = LEVEL[key];
    for (const side of ['blue', 'red']) for (const face of faces(key)) { const list = g => (panel ? g.bays : g.ports).filter(p => p.side === side && p.level === level), n = list(make(spec, side)).length;
      for (let i = side === 'blue' ? 0 : 1; i < n; i += n > 4 ? 3 : 2) for (const off of [-3, 2.5]) {
        const g = make(spec, side); if (!panel) cover(g); hold(g, panel ? g.panels : g.balls); const p = list(g)[i], ready = attack(g, p.at, p.n, key, face, off), before = g.score[side], w = where(g); g.shoot(); run(g, 0.9); all++;
        if (ready && g.score[side] - before === (panel ? level === 'ship' ? 5 : 2 : 3)) good++; else bad.push(`${side} ${i} off ${off} face ${face} ready ${ready} points ${g.score[side] - before} goal ${p.at.map(Math.round).join(' ')} ${w}`);
      } }
    if (bad.length) console.log(`   ${name} ${key} ${good} of ${all}\n   ` + bad.slice(0, 3).join('\n   ')); assert.ok(good >= all * 0.85, `${good} of ${all}`);
  });
  for (const key of ['r1', 'r2', 'r3', 'h1', 'h2', 'h3']) if (!poses[key] && (key[0] === 'h' ? spec.only !== 'cargo' : spec.only !== 'panel')) test(`${name} says that it does not reach ${key}`, () => { const g = make(spec); hold(g, key[0] === 'h' ? g.panels : g.balls); g.setPose(key); assert.equal(g.pose, 'stow'); assert.match(g.event.text, /reach/); });
  if (poses.floor) test(`${name} takes ${rig.tools.floor.piece} from the floor`, () => { for (const a of [0, 2]) {
    const g = make(spec), t = tool(rig, 'floor', poses.floor.ways[0].to), s = Math.sign(t.p[0]), panel = rig.tools.floor.piece === 'panel'; empty(g); g.sim.reset(-4, -1.8, a); const b = g.free(panel ? g.panels : g.balls), d = (Math.abs(t.p[0]) + 16) * s; g.put(b, 'field', [-4 + d * Math.cos(a) * IN, panel ? 0.01 : 6.6 * IN, -1.8 - d * Math.sin(a) * IN]);
    g.intake(true); assert.equal(g.pose, 'floor'); run(g, 0.7); g.sim.drive({ x: 0.3 * s, z: 0, robot: true }); run(g, 1.2); assert.ok(g.caught, 'the controller shakes'); assert.ok(g.held === b, where(g)); g.intake(false); g.sim.drive({ x: 0, z: 0 }); run(g, 1.8); assert.equal(g.pose, 'stow'); g.setPose(panel ? 'h1' : 'r1'); assert.equal(g.pose, panel ? 'h1' : 'r1');
  } });
  for (const [key, kind] of [['load', 'cargo'], ['hload', 'panel']]) if (poses[key]) test(`${name} gets ${kind} at the station`, () => { for (const side of ['blue', 'red']) for (const z of [-1, 1]) for (const face of faces(key)) { const k = side === 'blue' ? 1 : -1, g = make(spec, side); empty(g); attack(g, [-k * HALF_L, 0, z * 135.1], [k, 0, 0], key, face, 2); assert.ok(g.caught, 'the controller shakes'); assert.equal(g.held?.kind, kind, `${side} ${z} face ${face} ${where(g)}`); run(g, 1.5); assert.equal(g.pose, 'stow'); } });
  test(`${name} takes only what it can use`, () => {
    const g = make(spec); assert.equal(g.held.kind, spec.only ?? 'cargo'); empty(g); g.sim.reset(0, -1.8, 0); for (const mode of [false, true]) { g.setMode(mode); g.intake(true); assert.notEqual(g.pose, 'stow', `intake with mode ${mode}`); assert.equal(g.pose === 'hload', !spec.only && mode || spec.only === 'panel' && !spec.disc); g.intake(false); run(g, 0.1); if (g.pose !== 'hload') assert.equal(g.pose, 'stow'); } if (spec.only) assert.equal(!!g.hatch, spec.only === 'panel');
    for (const key of ['r1', 'ship']) { g.choose('stow'); g.choose(key); assert.notEqual(g.pose, 'stow', 'a height button works with empty hands'); }
  });
  test(`${name} moves only where its joints can go`, () => { // every pose after every other one: limits, rules, and the time that it takes
    const g = make(spec), keys = Object.keys(poses).filter(k => !['feed', 'carry', 'hcarry'].includes(k)); let slow = 0, name2 = ''; g.sim.reset(0, -1.8, 0);
    for (const a of keys) for (const b of keys) for (const w of new Set([0, poses[b].ways.length - 1])) {
      if (a === b) continue; empty(g); for (const [k, f] of [[a, 0], [b, w]]) { g.pose = k; g.flip = f; g.goals(); let t = 0; do { g.move(); t += DT; for (const j in g.j) { const [, , lo, hi] = spec.joints[j]; assert.ok(g.j[j].at > lo - 0.6 && g.j[j].at < hi + 0.6, `${j} ${g.j[j].at}`); } for (const r of rig.rules) { const v = g.j[r.joint].at; if (v > r.between[0] + 2 && v < r.between[1] - 2) for (const n in r.needs) assert.ok(g.j[n].at < r.needs[n][1] + 1.5, `${a} to ${b}: ${n} is at ${g.j[n].at.toFixed(1)} with ${r.joint} at ${v.toFixed(0)}`); } } while (g.arriving && t < 4); assert.ok(t < 4, `${a} to ${b} never arrives`); if (t > slow) slow = t, name2 = `${a} to ${b}`; }
    } console.log(`   ${name}: slowest move ${slow.toFixed(1)} s, ${name2}`);
  });
}
test('a chain of blocks moves like in the CAD', () => {
  const rig = { bodies: { LIFT: { on: 'base', joint: 'Lift', at: [0, 0, 0], axis: [0, 1, 0], slide: true }, ARM: { on: 'LIFT', joint: 'Arm', at: [2, 10, 0], axis: [0, 0, 1] }, TURN: { on: 'ARM', joint: 'Turn', at: [2, 10, 0], axis: [0, 1, 0] } }, follow: [{ name: 'Turn', of: { Arm: 2 }, plus: -90, range: [-180, 90] }], rules: [{ joint: 'Arm', between: [30, 150], needs: { Lift: [0, 5] } }], tools: {} };
  const v = values(rig, { Lift: 20, Arm: 90 }), a = carry(rig, 'ARM', v, [12, 10, 0], [1, 0, 0]); assert.equal(v.Turn, 90); assert.ok(Math.hypot(a.p[0] - 2, a.p[1] - 40, a.p[2]) < 1e-9 && Math.hypot(a.d[0], a.d[1] - 1, a.d[2]) < 1e-9);
  assert.deepEqual(allowed(rig, { Lift: 20, Arm: 0 }, { Lift: 30, Arm: 180 }), { Lift: 5, Arm: 30 }); assert.deepEqual(allowed(rig, { Lift: 4, Arm: 60 }, { Lift: 30, Arm: 180 }), { Lift: 5, Arm: 180 }); assert.deepEqual(allowed(rig, { Lift: 4, Arm: 170 }, { Lift: 30, Arm: 180 }), { Lift: 30, Arm: 180 });
});
