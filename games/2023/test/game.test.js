// The game logic of 2023 with the real robots. node --conditions=game2023 --test games/2023/test/game.test.js
// ONLY=align runs one group: basic, score, align, intake, balance, match or net. PART=0/3 runs every third robot, from 0.
import test from 'node:test'; import assert from 'node:assert/strict';
import { RAPIER, DT, Solo, driver, random } from './drivers.js'; import { DriveSim, makeWorld } from '../../../src/drive.js'; import { Game, Field, route, cleanSetup, grip, CONES, CUBES, REACH } from '../game.js'; import { ROBOTS } from '../robots.js'; import { IN, HALF_L, HALF_W, STATIONS, NODES, MARKS } from '../field.js'; import { CONE, CUBE, lying } from '../pieces.js';
const group = (name, title, f) => { if (!process.env.ONLY || process.env.ONLY === name) test(title, f); }, [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number), mine = ROBOTS.filter((_, i) => i % parts === part), IDLE = { x: 0, z: 0, turn: 0 };
const ALL = ROBOTS.find(r => ['shelfCone', 'shelfCube', 'lowCone', 'highCone', 'highCube'].every(k => r.poses[k]) && r.real === 'swerve') ?? ROBOTS[0]; // for the tests that need one robot that can do everything
const make = (spec = ALL, set = {}) => { const g = new Game(new DriveSim(RAPIER, set, spec), 'blue'); g.autoAim = false; return g; }, free = g => g.sim.world.free();
const run = (g, s, stop, cmd = IDLE) => { let t = 0; for (; t < s && !stop?.(); t += DT) { g.sim.drive(cmd); g.step(); } return t; };
const fresh = (g, side, hold, match = false) => { g.side = side; g.start.hold = hold; g.setMode(false, 0); g.newField(match); if (match) g.go(); }, both = ['blue', 'red'];
const aims = spec => Object.entries(spec.poses).filter(([, p]) => p.aim?.piece).map(([key, p]) => ({ key, ...p.aim, name: ['low', 'mid', 'high'][p.aim.row] })), POINTS = [2, 3, 5];
/** Every piece is either in the game or in a stock. */
const whole = f => { for (const [kind, list, all] of [['cone', f.cones, CONES], ['cube', f.cubes, CUBES]]) { assert.equal(list.length, all); assert.equal(list.filter(b => b.where === 'none').length, f.stocks.blue[kind] + f.stocks.red[kind], `${kind}s in stock`); } for (const n of f.nodes) for (const b of n.pieces) assert.ok(b.where === 'node' && b.home === n); };

group('basic', 'a new field: pieces on the marks, stocks, one piece in the robot', () => {
  const g = make(); g.start.setup = { blue: ['cone', 'cube', 'x'], red: null }; fresh(g, 'blue', 'cube', true); assert.deepEqual(g.f.setup, { blue: ['cone', 'cube', 'cone', 'cube'], red: ['cube', 'cone', 'cone', 'cube'] }); assert.deepEqual(cleanSetup(7), cleanSetup()); whole(g.f); assert.equal(g.held.kind, 'cube');
  const on = g.f.all.filter(b => b.where === 'field'); assert.equal(on.length, 8); for (const m of MARKS) assert.ok(on.some(b => Math.hypot(b.body.translation().x / IN - m.at[0], b.body.translation().z / IN - m.at[2]) < 0.1)); run(g, 2); for (const b of on) assert.ok(Math.abs(b.body.translation().y / IN - (b.kind === 'cone' ? CONE.tall / 2 : CUBE.size / 2)) < 0.4, 'they stand still on the marks'); free(g);
});
group('basic', 'the turn of a held piece: y is up, x is the way', () => {
  const rnd = random(3), turn = (q, v) => { const { x, y, z, w } = q, [a, b, c] = v, t = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)]; return [a + w * t[0] + y * t[2] - z * t[1], b + w * t[1] + z * t[0] - x * t[2], c + w * t[2] + x * t[1] - y * t[0]]; };
  for (let i = 0; i < 300; i++) { const v = () => [0, 0, 0].map(() => rnd() * 2 - 1), u = v().map((c, k, a) => c / Math.hypot(...a)), w = v(), q = grip(u, w), y = turn(q, [0, 1, 0]), x = turn(q, [1, 0, 0]), k = w.reduce((s, c, n) => s + c * u[n], 0), r = w.map((c, n) => c - u[n] * k), l = Math.hypot(...r); assert.ok(y.every((c, n) => Math.abs(c - u[n]) < 1e-6)); if (l > 0.1) assert.ok(x.every((c, n) => Math.abs(c - r[n] / l) < 1e-6)); }
});
group('basic', 'the way around the charge stations and the barrier', () => {
  const rnd = random(4), room = 19, at = () => [(rnd() * 2 - 1) * 230, (rnd() * 2 - 1) * (HALF_W - 20)], solid = ([x, z], m = 0) => STATIONS.some(s => Math.abs(x - s.at[0]) < s.toe + m && Math.abs(z - s.at[2]) < s.half[1] + m) || Math.abs(Math.abs(x) - 232) < 39 + m && Math.abs(z + 58.48) < 0.3 + m; let n = 0;
  for (let i = 0; i < 600; i++) { const a = at(), b = at(); if (solid(a, 9) || solid(b, 9)) continue; n++; let p = a, far = 0, k = 0; for (; k < 9 && (p[0] !== b[0] || p[1] !== b[1]); k++) { const r = route(p, b, room), m = 60; for (let j = 1; j < m; j++) assert.ok(!solid([p[0] + (r.next[0] - p[0]) * j / m, p[1] + (r.next[1] - p[1]) * j / m]), `${a} to ${b}`); far += Math.hypot(r.next[0] - p[0], r.next[1] - p[1]); p = r.next; } assert.ok(k < 9, 'it gets there'); assert.ok(far < 900); } assert.ok(n > 300);
});

for (const spec of mine) group('score', `${spec.id} ${spec.robot}: from the right place every row scores, from too far away it misses`, () => {
  const g = make(spec); for (const { key, row, piece, name } of aims(spec)) for (const side of both) {
    const node = NODES.find(n => n.side === side && n.row === row && n.grid === 1 && (row === 0 || n.kind === piece)), w = spec.poses[key].ways[0], look = Math.atan2(node.n[2], -node.n[0]), right = [Math.sin(look), Math.cos(look)];
    for (const far of [0, 18]) {
      fresh(g, side, piece); const x = node.at[0] + node.n[0] * (w.stand + far) - right[0] * (w.side ?? 0), z = node.at[2] + node.n[2] * (w.stand + far) - right[1] * (w.side ?? 0); g.sim.reset(x * IN, z * IN, look - (w.face ?? 0) * Math.PI / 180); run(g, 0.1); g.choose(name); run(g, 4, () => g.t > 0.5 && g.t >= g.busy && !g.next && !g.arriving); run(g, 0.3); const b = g.held, was = g.score[side], sure = g.ready; g.shoot(); assert.ok(!g.held); run(g, 5, () => b.where === 'node' || g.event?.text === 'Missed'); run(g, 0.2); const what = `${key} ${side} ${far}`;
      if (!far) { assert.ok(sure, `${what}: ready`); assert.equal(b.where, 'node', what); assert.equal(b.home.row, row); assert.equal(g.score[side] - was, POINTS[row]); assert.equal(g.count, 1); } else { assert.ok(!sure || b.where === 'node', `${what}: ready keeps its word`); if (row) { assert.ok(b.home?.row !== row, what); if (b.where === 'field') { assert.equal(g.score[side], was); assert.equal(g.event.text, 'Missed'); } else assert.equal(g.score[side] - was, POINTS[b.home.row]); } } // too short, it can still fall into the row below whole(g.f);
    }
  } free(g);
});

/** Auto align from many places. Gives [successes, tries, mean time]. */
function aligns(spec, set, runs, seed) {
  const g = make(spec, set), rnd = random(seed), all = {}; for (const [key, pose] of Object.entries(spec.poses)) {
    const a = pose.aim; if (!a) continue; const piece = a.piece ?? (key.endsWith('Cone') ? 'cone' : 'cube'), name = a.piece ? ['low', 'mid', 'high'][a.row] : key, o = all[key] = { good: 0, n: 0, time: 0, bad: [] };
    for (const side of both) for (let i = 0; i < runs; i++) {
      const k = side === 'blue' ? 1 : -1; fresh(g, side, piece); g.setMode(piece === 'cube', a === 'chute' ? 2 : a === 'shelf' ? 1 : 0); if (!a.piece) { const b = g.held; g.f.gone(b); g.stock[b.kind]++; }
      const at = a.piece ? i % 2 ? [-HALF_L + 54 + 23 + rnd() * 16, -32 + rnd() * 162] : [-100 + rnd() * 50, -30 + rnd() * 160] : a === 'shelf' ? [225 + rnd() * 45, -135 + rnd() * 50] : [175 + rnd() * 90, -115 + rnd() * 30]; // in front of the grid, or behind the charge station; or in the loading zone
      g.sim.reset(k * at[0] * IN, at[1] * IN, rnd() * 6.28); run(g, 0.05); const was = g.score[side], had = g.held; if (a.piece) g.choose(name); else g.setPose(name); g.setAlign(rnd() < 0.5 ? 'left' : 'right'); let hard = 0, v = 0; const t = run(g, 9, () => { const now = g.sim.speed; hard = Math.max(hard, v - now); v = now; return a.piece ? g.pilot?.done && g.ready : g.held; }); if (a.piece) { g.shoot(); run(g, 5, () => had.where === 'node' || g.event?.text === 'Missed'); }
      const ok = a.piece ? had.where === 'node' && had.home.row === a.row && g.score[side] - was >= POINTS[a.row] : g.held?.kind === piece; o.n++; if (ok) o.good++, o.time += t; else o.bad.push(`${k > 0 ? 'blue' : 'red'} ${t.toFixed(1)} s from ${at.map(Math.round)}, now ${Math.round(g.me.x / IN)} ${Math.round(g.me.z / IN)}: ${g.event?.text}`); o.hard = Math.max(o.hard ?? 0, hard); whole(g.f); g.setAlign(null);
    }
  } free(g); return all;
}
for (const spec of mine) for (const drive of spec.real === 'tank' ? ['tank'] : ['swerve', 'tank']) group('align', `${spec.id} ${spec.robot}: auto align with ${drive}`, () => {
  const all = aligns(spec, { drive }, 4, 11); let good = 0, n = 0; const line = Object.entries(all).map(([k, o]) => { good += o.good; n += o.n; return `${k} ${o.good}/${o.n} ${(o.time / o.good).toFixed(1)} s`; }); console.log(`   ${spec.id} ${drive}: ${good} of ${n}. ${line.join(', ')}`);
  for (const [k, o] of Object.entries(all)) { assert.ok(o.good >= o.n * (drive === 'swerve' ? 0.9 : 0.75), `${k}: ${o.bad.join('; ')}`); assert.ok(o.time / o.good < (drive === 'swerve' ? 3.2 : 6), `${k} takes ${o.time / o.good} s`); assert.ok(o.hard < 1.5, `${k}: loses ${o.hard} m/s in one step`); } assert.ok(good / n >= (drive === 'swerve' ? 0.97 : 0.9), Object.values(all).flatMap(o => o.bad).join('; '));
});
group('align', 'left and right are as the driver sees them, on both sides', () => {
  const g = make(); for (const side of both) for (const want of ['left', 'right']) { const k = side === 'blue' ? 1 : -1; fresh(g, side, 'cone'); g.sim.reset(-k * 235 * IN, 49.6 * IN, k > 0 ? Math.PI : 0); g.choose('high'); g.setAlign(want); run(g, 0.02); assert.equal(Math.sign(g.pilot.goal.at[2] - 49.6), (want === 'left' ? -1 : 1) * k, `${side} ${want}`); assert.equal(g.pilot.goal.grid, 1); g.setAlign(null); } free(g);
});
group('align', 'it takes the next free node, and tells when it is too far away', () => {
  const g = make(); fresh(g, 'blue', 'cube'); g.sim.reset(-230 * IN, 50 * IN, Math.PI); const top = g.f.nodes.filter(n => n.side === 'blue' && n.row === 2 && n.kind === 'cube'); g.f.stocks.blue.cube--; g.f.store(g.f.free('cube'), top[1], 'node'); g.choose('high'); g.setAlign('left'); run(g, 0.02); assert.ok(g.pilot.goal !== top[1] && g.pilot.goal.kind === 'cube'); g.setAlign(null); g.sim.reset(200 * IN, 0, 0); g.setAlign('left'); assert.match(g.event.text, /Too far/); assert.ok(!g.pilot); free(g);
});

for (const spec of mine) group('intake', `${spec.id} ${spec.robot}: takes what its poses promise`, () => {
  const g = make(spec), p = spec.poses, cases = [['floorCone', 'cone', 'up'], ['tipCone', 'cone', 'away'], ['tipCone', 'cone', 'here'], ['floorCube', 'cube', 'up']]; for (const [pose, kind, how] of cases) for (const off of [-3, 0, 3]) {
    if (!p[pose]) continue; fresh(g, 'blue', kind); const first = g.held; g.f.gone(first); g.stock[kind]++; for (const b of g.f.all) if (b.where === 'field') { g.f.gone(b); g.f.stocks.blue[b.kind]++; } const b = g.f.free(kind); g.stock[kind]--; g.sim.reset(0, -3, 0); run(g, 0.05); g.setMode(kind === 'cube', 0); g.setPose(pose); run(g, 2, () => g.t > 0.3 && !g.arriving); const r = g.now, hand = r.low && spec.rig.tools.floor.pieces?.includes(kind) ? r.low : r[kind], t = hand.at, u = Math.abs(t[0]) > Math.abs(t[2]) ? [Math.sign(t[0]), 0] : [0, Math.sign(t[2])];
    const tip = hand.up, l = Math.hypot(tip[0], tip[2]) || 1, to = [tip[0] / l, tip[2] / l].map(v => how === 'here' ? -v : v), lay = 104 * Math.PI / 180 / 2, q = how === 'up' ? { x: 0, y: 0, z: 0, w: 1 } : { x: Math.sin(lay) * to[1], y: 0, z: -Math.sin(lay) * to[0], w: Math.cos(lay) };
    g.setPose('stow'); run(g, 1.5); g.f.put(b, 'field', [g.me.x + t[0] + u[0] * 0.7 + Math.abs(u[1]) * off * IN, how === 'up' ? (kind === 'cone' ? 6.45 : 4.8) * IN : 0.12, g.me.z + t[2] + u[1] * 0.7 + Math.abs(u[0]) * off * IN], [0, 0, 0], q); run(g, 0.6); if (how !== 'up') assert.equal(lying(b), 'side'); g.intake(true); run(g, 1); const s = 0.35, time = run(g, 3, () => g.held, spec.real === 'tank' || g.sim.tank ? { x: u[0] * s, z: 0, turn: 0 } : { x: u[0] * s, z: u[1] * s, turn: 0 }); g.intake(false);
    if (how === 'here') assert.ok(!g.held, 'a cone that points the wrong way stays'); else { assert.ok(g.held === b, `${pose} ${off} in to the side, after ${time} s: ${g.event?.text}`); run(g, 1.5); assert.equal(g.pose, 'stow'); } whole(g.f);
  } free(g);
});
group('intake', 'the human player brings the other piece when the driver wants it, and takes back what nobody needs', () => {
  const g = make(), { f } = g; fresh(g, 'blue', 'cone'); f.gone(g.held); g.stock.cone++; g.sim.reset(270 * IN, -108 * IN, 0); g.setMode(false, 1); run(g, 1.5); const s = f.trays.find(s => s.piece); assert.equal(s?.piece.kind, 'cone'); assert.equal(s.side, 'blue'); assert.ok(f.shelves[s.i] > 0.6); assert.ok(f.trays.filter(s => s.side === 'red').every(s => !s.piece)); whole(f); g.setMode(true, 1); run(g, 2.5); assert.equal(f.trays.find(s => s.piece)?.piece.kind, 'cube'); assert.equal(f.trays.filter(s => s.piece).length, 1); whole(f);
  g.stock.cube = 0; f.gone(f.trays.find(s => s.piece).piece); f.match = true; run(g, 3); assert.ok(f.trays.every(s => !s.piece), 'the stock is empty'); assert.match(g.event.text, /No cubes left/); free(g);
});

/** A robot goes on the charge station by itself. from: inches from the middle. */
const climb = (g, side, dx, dz, h) => { const s = STATIONS.find(s => s.side === side).at; g.sim.reset((s[0] + dx) * IN, (s[2] + dz) * IN, h); };
for (const spec of mine) group('balance', `${spec.id} ${spec.robot}: balances alone and with a partner, and stays when the driver lets go`, () => {
  const drives = spec.real === 'tank' ? ['tank'] : ['swerve', 'tank']; for (const drive of drives) {
    const a = make(spec, { drive }), b = new Game(new DriveSim(RAPIER, { drive }, spec, a.sim.world), 'blue', a.f, 1), rnd = random(9), times = []; b.autoAim = false;
    for (const two of [false, true]) for (let i = 0; i < 6; i++) {
      const side = both[i % 2], k = i % 2 ? -1 : 1, in_ = i % 3 === 0; a.side = b.side = side; a.f.newField(); const dx = in_ ? -k * (62 + rnd() * 16) : k * (64 + rnd() * 50); climb(a, side, dx, (rnd() - 0.5) * 110, rnd() * 6.28); climb(b, side, two ? -Math.sign(dx) * 72 : k * 300, -25, 0);
      const who = two ? [b, a] : [a], limit = two ? 15 : 9; let t = 0, since = null; for (; t < limit && !(since !== null && t - since > 0.6); t += DT) { b.sim.drive(IDLE); a.sim.drive(IDLE); if (two) b.setClimb(true); if (!two || t > 4.5) a.setClimb(true); a.step(); since = a.f.balance[side].level && who.every(g => g.hab === 10 && g.sim.speed < 0.15) ? since ?? t : null; }
      assert.ok(t < limit, `${drive} ${two ? 'two' : 'one'} ${i}: angle ${(a.f.balance[side].angle * 57.3).toFixed(1)}, ${who.map(g => `${g.way?.phase} ${g.hab} ${JSON.stringify(g.dock)}`)}`); times.push(t); a.setClimb(false); b.setClimb(false); run(a, 2, null); assert.equal(a.f.hab(side), 10 * who.length, 'after the driver let go'); assert.ok(a.sim.upright);
    } console.log(`   ${spec.id} ${drive}: alone ${(times.slice(0, 6).reduce((x, y) => x + y) / 6).toFixed(1)} s, the second one ${(times.slice(6).reduce((x, y) => x + y) / 6 - 4.5).toFixed(1)} s after the first had 4.5 s`); free(a);
  }
});
group('balance', 'two robots that press at the same moment both get on, from the same side or from two sides', () => {
  const rnd = random(5), w = makeWorld(RAPIER), f = new Field(RAPIER, w), s = STATIONS[0].at, g = [0, 1].map(k => new Game(new DriveSim(RAPIER, {}, ALL, w), 'blue', f, k)); let good = 0; for (let i = 0; i < 8; i++) { f.newField(); g.forEach((q, k) => { const d = i % 2 || k ? 1 : -1; q.sim.reset((s[0] + (d > 0 ? 66 + k * 38 * (i % 2) + rnd() * 20 : -64 - rnd() * 10)) * IN, (s[2] + rnd() * 70 - 35) * IN, rnd() < 0.5 ? 0 : Math.PI); q.autoAim = false; }); const wait = g.map(() => rnd() * 1.5); let t = 0, ok = 0; for (; t < 18 && ok < 0.5; t += DT) { g.forEach((q, k) => { q.sim.drive(IDLE); q.setClimb(t > wait[k]); }); f.step(); ok = f.hab('blue') === 20 ? ok + DT : 0; } if (ok >= 0.5) good++; } assert.ok(good >= 7, `${good} of 8`); w.free();
});
group('balance', 'a driver can do it without the button, and a tilted station is worth less', () => {
  const g = make(); fresh(g, 'blue', 'cone'); climb(g, 'blue', 80, 0, Math.PI); const s = STATIONS[0].at; run(g, 3, () => g.me.x / IN < s[0] + 17, { x: -0.35, z: 0, turn: 0 }); run(g, 1.5); assert.ok(!g.f.balance.blue.level); assert.equal(g.hab, 6, 'docked'); const b = g.f.balance.blue; let calm = 0, t = 0; for (; t < 12 && calm < 1; t += 0.2) { const lean = b.angle * 57.3; run(g, 0.2, null, { x: Math.abs(lean) > 2.5 ? Math.sign(lean) * 0.05 : 0, z: 0, turn: 0 }); calm = b.level ? calm + 0.2 : 0; } assert.ok(t < 12, 'gentle pushes to the side that is up'); assert.equal(g.hab, 10, 'engaged'); free(g);
});

group('match', 'auto: early pieces and the charge station count more, a link and the end game', () => {
  const s = new Solo([{ id: ALL.id }], { hold: () => 'cone' }), [b] = s.bots, g = b.game, f = s.f; s.run(4, () => ({ align: 'left', press: g.pilot?.done && g.ready ? ['!'] : g.aim ? [] : ['high'] })); s.run(0.5); assert.equal(f.score.blue, 6, 'a high cone in auto'); assert.equal(f.hab('blue'), 0, 'no points for parking now'); s.run(10.3, () => ({ climb: true })); s.run(1, () => ({ climb: true })); assert.equal(f.charge.blue, 12, g.event.text); assert.equal(f.moved.blue, 0); assert.equal(f.score.blue, 18);
  const low = f.nodes.filter(n => n.side === 'blue' && n.row === 0); for (const n of low.slice(0, 2)) { f.stocks.blue.cone--; f.store(f.free('cone'), n, 'node'); } f.score = f.sum(); assert.equal(f.score.blue, 22); const c = f.free('cone'); f.stocks.blue.cone--; f.put(c, 'field', [low[2].at[0] * IN, 0.17, low[2].at[2] * IN], [0, 0, 0], { x: 0, y: 0, z: 0, w: 1 }); c.by = g; s.run(1, () => ({ climb: true })); assert.equal(f.score.blue, 22 + 2 + 5); assert.match(g.event.text, /^\+7, link/);
  f.clock = 119; s.run(0.5, () => ({ climb: true })); assert.equal(g.hab, 0); s.run(1, () => ({ climb: true })); assert.equal(g.hab, 10); assert.equal(f.hab('blue'), 10); const r = f.board().blue; assert.equal(r.end, 10); assert.equal(r.auto, 12); assert.equal(r.ranking.result, 2); f.clock = 149.9; s.run(0.5); assert.ok(f.over); g.shoot(); s.run(3); assert.ok(f.final); assert.equal(f.hab('blue'), 10); whole(f); s.world.free();
});
group('match', 'leaving the community in auto is worth 3, once', () => { const s = new Solo([ALL.id]), [b] = s.bots, d = ({ game: g }) => g.me.z / IN > -20 && g.me.x / IN < -210 ? { z: -0.6 } : { x: g.sim.tank ? -0.5 : 0.5 }; s.run(3.5, d); s.run(0.5); assert.equal(s.f.moved.blue, 1); assert.equal(s.f.score.blue, 3); assert.equal(b.game.points, 3); assert.match(b.game.event.text, /\+3/); s.world.free(); });
const six = (seed, shift = 0) => Array.from({ length: 6 }, (_, i) => ({ id: mine[(i + shift) % mine.length].id, drive: driver({ feed: i > 3 ? [0, 2] : [1], first: i >> 1, end: 22 - (i >> 1) * 3 }) }));
group('match', 'six drivers play a full match: points, links, no piece gets lost', () => {
  const s = new Solo(six(1), { seed: 1 }), { f } = s, t = performance.now(); let n = 0, worst = 0; s.run(154.5, null, () => { if (++n % 60 === 0) whole(f); for (const b of s.bots) { const g = b.game; if (!g.sim.upright) n.fell = true; worst = Math.max(worst, Math.abs(g.me.y)); } }); const ms = (performance.now() - t) / (154.5 * 240); whole(f);
  const d = f.board(), count = s.bots.map(b => b.game.count), own = side => 2 * f.nodes.filter(n => n.side === side && f.filled(n) && n.row === 0).length + 3 * f.nodes.filter(n => n.side === side && f.filled(n) && n.row === 1).length + 5 * f.nodes.filter(n => n.side === side && f.filled(n) && n.row === 2).length;
  console.log(`   blue ${f.score.blue} + ${f.hab('blue')}, red ${f.score.red} + ${f.hab('red')}; scored ${count}; links ${d.blue.links.length} and ${d.red.links.length}, co-op ${d.together}, ranking ${d.blue.ranking.total} and ${d.red.ranking.total}; ${ms.toFixed(2)} ms a step`);
  assert.ok(f.over && f.final); assert.ok(worst < 0.6, 'nobody flies'); assert.ok(count.reduce((a, b) => a + b) >= 20, `${count}`); for (const side of both) { assert.equal(f.score[side], own(side) + d[side].links.length * 5 + d[side].early + f.charge[side] + 3 * f.moved[side], side); assert.equal(f.nodes.filter(n => n.side === side && n.pieces.length > 1 && n.pieces.length).length <= 27, true); } assert.ok(ms < 1.5); s.world.free();
});
group('match', 'random drivers press everything for a whole match', () => {
  const rnd = random(21), s = new Solo(six(1, 3).map(({ id }) => ({ id })), { seed: 5 }), press = ['low', 'mid', 'high', 'stow', '!'], now = new Map(); s.run(154, (b, t) => { let o = now.get(b); if (!o || t > o.until) now.set(b, o = { until: t + 0.2 + rnd() * 1.6, x: rnd() * 2 - 1, z: rnd() * 2 - 1, turn: rnd() < 0.5 ? 0 : rnd() * 2 - 1, intake: rnd() < 0.4, mode: rnd() < 0.5, feed: Math.floor(rnd() * 3), align: [null, null, 'left', 'right'][Math.floor(rnd() * 4)], climb: rnd() < 0.1, slow: rnd() < 0.2, press: [press[Math.floor(rnd() * 5)]] }); else o.press = []; return o; }, () => { for (const b of s.bots) { const p = b.game.me; assert.ok([p.x, p.y, p.z].every(Number.isFinite) && Math.abs(p.x) < HALF_L * IN && Math.abs(p.z) < HALF_W * IN && p.y > -0.1, 'inside the field'); } }); whole(s.f); for (const b of s.f.all) if (b.where === 'field') assert.ok(Number.isFinite(b.body.translation().x)); s.world.free();
});

group('net', 'a copy of the match from codes and extra() is the same', () => {
  const s = new Solo(six(1), { seed: 3 }), { f } = s, w = makeWorld(RAPIER), c = new Field(RAPIER, w); c.remote = true; for (const b of s.bots) new Game(new DriveSim(RAPIER, {}, b.spec, w), b.game.side, c, b.game.id); c.newField(true); const seen = new Set();
  for (let k = 0; k < 30; k++) {
    s.run(2); const codes = f.all.map(b => f.code(b)); for (const v of codes) { assert.ok(Number.isInteger(v) && v >= 0 && v < 32000); seen.add(v > 999 ? 'feed' : v > 199 ? 'node' : v > 99 ? 'held' : v); } for (let twice = 0; twice < 2; twice++) c.all.forEach((b, i) => { if (c.code(b) !== codes[i]) c.setCode(b, codes[i]); }); assert.deepEqual(c.all.map(b => c.code(b)), codes);
    const n = JSON.parse(JSON.stringify(f.extra())); assert.ok(n.every(Number.isInteger)); c.clock = f.clock; c.setExtra(n); assert.deepEqual(c.score, f.score); assert.deepEqual(c.stocks, f.stocks); assert.deepEqual(c.sum(), f.sum()); c.nodes.forEach((n, i) => assert.equal(n.early, f.nodes[i].early)); for (const g of c.robots) assert.equal(g.held?.kind, f.robots.find(o => o.id === g.id).held?.kind);
  } assert.ok(seen.has('node') && seen.has('held') && seen.has('feed'), [...seen].join()); s.world.free(); w.free();
});
group('net', 'the browser of a player does not make pieces or points by itself', () => {
  const g = make(), { f } = g; fresh(g, 'blue', 'cone', true); f.remote = true; g.f.gone(g.held); g.sim.reset(280 * IN, -108 * IN, 0); g.setMode(false, 1); const before = f.all.map(b => f.code(b)); run(g, 3); assert.deepEqual(f.all.map(b => f.code(b)), before); assert.deepEqual(f.moved, { blue: 0, red: 0 }); assert.equal(g.hab, 0); free(g);
});
group('basic', 'the page may take another robot for a moment, for pictures and speeds', () => {
  for (const spec of ROBOTS) { const g = make(spec), { sim } = g, n = sim.shell.length, own = { ...sim.set }; sim.setRobot(ROBOTS[0]); sim.setRobot(spec, own); if (spec.poses.forks) g.setPose('forks'); run(g, 1.5); assert.equal(sim.shell.length, n, spec.id); if (spec.poses.forks) assert.ok(g.tines.length && g.tines.every(c => c.isEnabled()), 'the forks are there'); free(g); }
});
group('basic', 'the message for a robot that reaches too far', () => { const g = make(); g.now = { ...g.reach(), hold: [(g.spec.size.l / 2 + REACH + 1) * IN, 0, 0] }; g.t += 5; g.warn(); assert.match(g.event.text, /48 in/); free(g); });
