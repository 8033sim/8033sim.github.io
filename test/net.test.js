// Playing together: rooms, joining, leaving, slow lines. ONLY=play runs one group: play, room or wire.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Party, player } from './players.js'; import { cleanInput, cleanPlayer, cleanName } from '../src/net.js';
const group = (name, title, f) => { if (!process.env.ONLY || process.env.ONLY === name) test(title, f); };
const brains = new Map(), auto = (b, t) => { if (!brains.has(b)) brains.set(b, player()); return brains.get(b)(b, t); };
const same = (p, b) => { const f = p.room.f, g = b.game.f; f.all.forEach((x, i) => assert.equal(g.code(g.all[i]), f.code(x), `${b.spec.id} piece ${i}`)); assert.deepEqual(g.score, f.score); for (const r of f.robots) { const o = g.robots.find(q => q.id === r.id), d = Math.hypot(o.me.x - r.me.x, o.me.z - r.me.z); assert.ok(d < 0.03, `${b.spec.id} sees robot ${r.id} ${(d * 1000).toFixed(0)} mm off`); } assert.equal(g.robots.length, f.robots.length); };
const party = (robots, line, seed) => { const p = new Party(seed); p.run(0.05); robots.forEach((r, i) => { p.add(r, { ...line, code: i ? p.room.code : undefined }); p.run(0.5); }); p.bots.forEach(b => assert.deepEqual(b.errors, [])); return p; };

group('stall', 'a line that stalls for a moment, as on busy Wi-Fi, does not make the game jump', () => {
  const p = party(['1323', '3647', '254'], { delay: 22, jitter: 14 }, 9); p.bots[0].say({ k: 'start' }); p.run(4, auto); const before = p.bots.map(b => b.mirror.stats.jumps); let next = p.now + 500, n = 0, worst = 0;
  p.run(24, auto, () => { if (p.now >= next) { const b = p.bots[n++ % 3], long = [120, 200, 280][n % 3]; b.up.hold = b.down.hold = p.now + long; next += 700; } }); p.run(2); const jumps = p.bots.map((b, i) => b.mirror.stats.jumps - before[i]); console.log(`   ${n} stalls, clock jumps ${jumps}`); assert.ok(Math.max(...jumps) === 0, `${jumps}`); for (const b of p.bots) same(p, b);
});
group('stall', 'when the delay changes for good, the game follows', () => {
  const p = party(['1323', '254'], { delay: 20, jitter: 8 }, 10); p.bots[0].say({ k: 'start' }); p.run(6, auto); const b = p.bots[1]; for (const d of [150, 20]) { b.up.delay = b.down.delay = d; const j = b.mirror.stats.jumps; p.run(4, auto); const ahead = b.mirror.tick - p.room.tick; console.log(`   delay ${d}: ${ahead} ticks ahead of the server, ${b.mirror.stats.jumps - j} jumps`); assert.ok(ahead > d * 0.06 && ahead < d * 0.06 + 12, `${ahead}`); assert.ok(b.mirror.stats.jumps - j <= 2); } p.run(1.5); same(p, b);
});
for (const [delay, jitter] of [[8, 3], [45, 20], [110, 40]]) group('play', `robots load and score with a delay of ${delay * 2} ms`, () => {
  const p = party(['1323', '3647', '2767', '971'], { delay, jitter }, 2); p.bots[0].say({ k: 'start' }); p.run(24, auto); p.run(1.5); const f = p.room.f;
  console.log(`   delay ${delay}: score ${JSON.stringify(f.score)}, scored ${f.robots.map(g => g.count)}, wrong guesses ${p.bots.map(b => b.mirror.stats.wrong)}, clock jumps ${p.bots.map(b => b.mirror.stats.jumps)}`);
  assert.ok(f.robots.filter(g => g.count > 0).length >= 3, 'most robots scored'); for (const b of p.bots) { same(p, b); assert.ok(b.mirror.stats.wrong <= 3); assert.equal(b.game.count, f.robots.find(g => g.id === b.game.id).count); }
});
for (const [delay, jitter] of [[8, 3], [80, 30]]) group('mode', `hatch panel mode stays on for the whole match with a delay of ${delay * 2} ms`, () => {
  const p = party(['1323', '254', '971', '2910'], { delay, jitter }, 6); p.bots[0].say({ k: 'start' }); const go = (b, t) => { const i = auto(b, t); return { ...i, mode: true, press: i.press?.filter(v => v !== 'hload') }; };
  p.run(20, go, () => { for (const g of p.room.f?.robots ?? []) if (p.room.tick > p.room.first + 30) assert.ok(g.hatch); }); p.run(1.5, () => ({ mode: true })); const f = p.room.f; console.log(`   delay ${delay}: scored ${f.robots.map(g => g.count)}, wrong guesses ${p.bots.map(b => b.mirror.stats.wrong)}`);
  assert.ok(f.robots.filter(g => g.count > 1 || g.count === 1 && g.held?.kind === 'panel').length >= 3, 'scored, and took the next panel without a button'); for (const b of p.bots) { same(p, b); assert.ok(b.mirror.stats.wrong <= 3); } p.run(0.6); for (const g of f.robots) assert.ok(!g.hatch, 'off again');
});
// every ported robot plays online, four in a match. BOTS=0 or 1 runs every second match
import { BOTS } from '#game/bots/index.js';
for (let n = 0; n < BOTS.length; n += 4) if (!process.env.BOTS || +process.env.BOTS === n / 4 % 2) group('bots', `${BOTS.slice(n, n + 4).map(b => b.id).join(', ')} play together`, () => {
  const p = party(BOTS.slice(n, n + 4).map(b => b.id), { delay: 40, jitter: 15 }, 3 + n); p.bots[0].say({ k: 'start' }); p.run(32, auto); const score = p.bots.map(b => b.game.points); p.run(2);
  console.log(`   ${p.bots.map((b, i) => `${b.spec.id} ${score[i]} points, ${b.mirror.stats.wrong} wrong guesses`).join('; ')}`); for (const b of p.bots) { same(p, b); for (const r of p.room.f.robots) { const o = b.game.f.robots.find(q => q.id === r.id); for (const k in r.j) assert.ok(Math.abs(o.j[k].at - r.j[k].at) < 1.5, `${b.spec.id} sees ${k} of ${r.spec.id} at ${o.j[k].at}, not ${r.j[k].at}`); } } assert.ok(score.filter(v => v > 0).length >= p.bots.length - 1, `points ${score}`);
});
group('play', 'the match ends, and the host starts a new one', () => {
  const p = party(['1323', '254'], { delay: 30, jitter: 5 }, 4); p.bots[0].say({ k: 'start' }); p.run(4, auto); p.room.first -= 60 * 140; for (const b of p.bots) b.mirror.start -= 60 * 140; p.run(12, auto); assert.ok(p.room.f.over); for (const b of p.bots) { assert.ok(b.game.over); same(p, b); }
  const at = p.room.f.robots.map(g => g.me.x); p.run(1, () => ({ x: 1 })); p.room.f.robots.forEach((g, i) => assert.ok(Math.abs(g.me.x - at[i]) < 0.02, 'nobody drives after the end'));
  p.bots[1].say({ k: 'start' }); p.run(0.3); assert.ok(p.room.f.over, 'only the host starts'); p.bots[0].say({ k: 'start' }); p.run(2); assert.ok(!p.room.f.over); assert.equal(p.room.f.robots[0].count, 0); const x = p.room.f.robots.map(g => g.me.x); p.run(0.6, () => ({ x: 1 })); p.room.f.robots.forEach((g, i) => assert.ok(Math.abs(g.me.x - x[i]) < 0.02, 'nobody drives in the countdown')); for (const b of p.bots) same(p, b);
  p.bots[0].say({ k: 'lobby' }); p.run(0.3); assert.equal(p.room.f, null); assert.equal(p.bots[1].room.playing, false);
});
group('play', 'a push moves the other robot for both', () => {
  const p = party(['1323', '2910'], { delay: 40, jitter: 10 }, 5); p.bots[0].say({ k: 'start' }); p.run(3.6); const f = p.room.f, [a, b] = f.robots; a.sim.reset(-0.6, 2, 0, 0.002); b.sim.reset(0.6, 2, Math.PI, 0.002); p.run(0.5); const x = b.me.x; p.run(1, q => ({ x: q === p.bots[0] ? 1 : 0 })); assert.ok(b.me.x - x > 0.1, `pushed ${b.me.x - x}`); assert.ok(b.me.x - a.me.x > 0.75, 'not through each other'); p.run(1); for (const q of p.bots) same(p, q);
});
group('room', 'six players, seats, wrong codes, a full game', () => {
  const p = party(['254', '1323', '2910', '2767', '3647', '971'], { delay: 5, jitter: 2 }, 1), r = p.room; assert.equal(new Set(r.players.map(q => q.side + q.station)).size, 6); assert.equal(r.players.filter(q => q.side === 'red').length, 3); assert.match(r.code, /^[A-HJKMNP-Z]{4}$/);
  const late = p.add('254', { code: r.code }), lost = p.add('254', { code: 'ZZZZ9' }); p.run(0.3); assert.match(late.errors[0], /full/); assert.match(lost.errors[0], /no game/); p.bots = p.bots.slice(0, 6);
  p.bots[1].say({ k: 'seat', side: r.players[0].side, station: r.players[0].station }); p.run(0.2); assert.equal(new Set(r.players.map(q => q.side + q.station)).size, 6, 'a taken seat stays taken');
  for (const b of p.bots) b.say({ k: 'me', robot: b.spec.id, set: b.set, spot: { d: 67.5, z: 0, turn: 0 } }); p.run(0.2); p.bots[0].say({ k: 'start' }); p.run(0.5); const g = r.f.robots; assert.equal(g.length, 6); for (const a of g) for (const b of g) assert.ok(a === b || Math.hypot(a.me.x - b.me.x, a.me.z - b.me.z) > 0.9, 'nobody starts inside another robot'); p.run(3); for (const b of p.bots) same(p, b);
});
group('room', 'the host moves players: 3 against 0, two trade places, nobody else may do it', () => {
  const p = party(['254', '1323', '2910'], { delay: 5, jitter: 2 }, 12), r = p.room, at = i => `${r.players[i].side} ${r.players[i].station}`, [a, b, c] = r.players.map(q => q.id), move = (bot, id, side, station) => { p.bots[bot].say({ k: 'move', id, side, station }); p.run(0.1); };
  const was = at(0); move(1, a, 'red', 3); assert.equal(at(0), was, 'only the host moves players'); for (const [i, id] of [a, b, c].entries()) move(0, id, 'blue', i + 1); assert.deepEqual([at(0), at(1), at(2)], ['blue 1', 'blue 2', 'blue 3']);
  move(0, a, 'blue', 3); assert.deepEqual([at(0), at(1), at(2)], ['blue 3', 'blue 2', 'blue 1'], 'they trade places'); for (const q of p.bots) assert.equal(q.me.side, 'blue');
  p.bots[0].say({ k: 'start' }); p.run(8, auto); p.run(1); assert.equal(r.f.robots.length, 3); assert.ok(r.f.robots.every(g => g.side === 'blue')); assert.ok(r.f.score.blue > 0); assert.equal(r.f.score.red, 0); for (const q of p.bots) same(p, q); move(0, a, 'red', 1); assert.equal(at(0), 'blue 3', 'not in a running match');
  p.bots[0].say({ k: 'lobby' }); p.run(0.2); move(0, c, 'red', 2); assert.equal(at(2), 'red 2'); p.bots[0].say({ k: 'start' }); p.run(4); assert.deepEqual(r.f.robots.map(g => g.side), ['blue', 'blue', 'red']); for (const q of p.bots) same(p, q);
});
group('room', 'every alliance fills its own cargo ship', () => {
  const p = party(['254', '1323'], { delay: 5, jitter: 2 }, 13), r = p.room, say = (i, side, ship) => { p.bots[i].say({ k: 'setup', side, value: ship }); p.run(0.1); }, other = r.players[1].side, own = r.players[0].side; assert.notEqual(own, other);
  say(1, own, 'panels'); assert.equal(r.setup[own], 'cargo', 'not the ship of the others'); say(1, other, 'panels'); assert.deepEqual(r.setup, { [own]: 'cargo', [other]: 'panels' }); say(0, other, 'cargo'); assert.equal(r.setup[other], 'cargo', 'the host sets both'); say(1, other, 'panels');
  p.bots[0].say({ k: 'start' }); p.run(4); for (const f of [r.f, ...p.bots.map(b => b.game.f)]) for (const s of [own, other]) assert.equal(f.bays.filter(b => b.level === 'ship' && b.side === s && b.panel?.null).length, s === other ? 6 : 0); for (const q of p.bots) same(p, q);
});
group('room', 'join a running match, leave, and the host goes', () => {
  const p = party(['1323', '3647'], { delay: 25, jitter: 5 }, 6); p.bots[0].say({ k: 'start' }); p.run(6, auto); const c = p.add('971', { code: p.room.code, delay: 60, jitter: 10 }); p.run(0.5, auto); assert.equal(c.room.playing, true); assert.ok(!c.mirror); c.say({ k: 'drop' }); p.run(5, auto); p.run(1.5); assert.equal(p.room.f.robots.length, 3); for (const b of p.bots) same(p, b);
  const held = p.room.f.robots[0].held; p.bots[0].say({ k: 'leave' }); const [gone] = p.bots.splice(0, 1); p.run(0.1); p.run(2); for (let i = 0; i < 3; i++) for (const t of gone.up.get(1e9)) gone.link?.hear(JSON.parse(t)); p.run(2); assert.equal(p.room.f.robots.length, 2); assert.equal(p.room.host.id, p.bots[0].game.id); for (const b of p.bots) same(p, b); if (held) assert.notEqual(held.where, 'held');
});
group('room', 'a lost line comes back to the same robot, a sleeping page catches up', () => {
  const p = party(['1323', '2767'], { delay: 30, jitter: 10 }, 7); p.bots[0].say({ k: 'start' }); p.run(5, () => ({ x: 0.5 })); const b = p.bots[1], token = b.room.token; b.cut(); const x = p.room.f.robots[1].me.x; p.run(3, () => ({ x: 0.5 })); const y = p.room.f.robots[1].me.x; p.run(1); assert.ok(Math.abs(p.room.f.robots[1].me.x - y) < 0.05, 'without a line the robot stops'); b.connect({ k: 'hello', token }); p.run(1.5); assert.equal(p.room.players.length, 2); same(p, b);
  b.away = true; p.run(8, () => ({ x: -0.5 })); b.away = false; p.run(1.5); same(p, b); assert.ok(x !== undefined);
  b.up.hold = b.down.hold = p.now + 900; p.run(3, () => ({ x: 0.3 })); p.run(1.5); same(p, b); b.cut(); const real = Date.now; Date.now = () => real() + 40000; p.run(0.1); Date.now = real; assert.equal(p.room.players.length, 1, 'after 30 s the seat is free');
});
group('wire', 'junk from the network does nothing', () => {
  for (const j of [null, [], [1, 2], [1, 'a', 0, 0, 0], [1.5, 0, 0, 0, 0], [1, NaN, 0, 0, 0], { k: 1 }, new Array(50).fill(1)]) assert.equal(cleanInput(j), null); assert.deepEqual(cleanInput([5, 9000, 0, -5000, 4095, '!', '__proto__', 'constructor', 'r1', 7]), [5, 1000, 0, -1000, 2047, '!', 'r1']);
  const c = cleanPlayer({ robot: '__proto__', set: { weight: 1e9, ratio: 'x', drive: 'jet', motor: 'constructor', evil: 1 }, spot: { d: NaN, z: 0, turn: 0 } }); assert.equal(c.robot, '254'); assert.equal(c.set.weight, 125); assert.equal(c.set.drive, 'swerve'); assert.equal(c.spot, null); assert.ok(!('evil' in c.set)); assert.equal(cleanName('<img src=x onerror=1>').includes('<'), false); assert.equal(cleanName(null), 'Driver');
  const p = party(['1323', '254'], { delay: 5, jitter: 1 }, 8); p.bots[0].say({ k: 'start' }); p.run(3.5); for (const m of [{ k: 'seat', side: 'green', station: 9 }, { k: 'me' }, { k: 'opts', setup: {} }, { k: 'setup', side: 'blue', value: {} }, { k: 'move', id: 'x', side: 'red', station: 1 }, { k: 'move' }, { k: 'nothing' }, [1e9, 0, 0, 0, 0], [-5, 1000, 0, 0, 0, '!'], 'text', 5]) p.bots[1].say(m); p.run(2); assert.equal(p.room.players.length, 2); assert.ok(p.room.f.robots.every(g => Number.isFinite(g.me.x) && g.sim.upright));
});
group('room', 'a full server says so, and a place is free again after leaving', () => {
  const p = new Party(12); p.rooms.people = 3; p.run(0.05); const a = p.add('254', { delay: 5 }); p.run(0.3); p.add('1323', { delay: 5, code: a.room.code }); p.add('971', { delay: 5 }); p.run(0.3); const late = p.add('2910', { delay: 5, code: a.room.code }); p.run(0.3); assert.match(late.errors[0] ?? '', /full with 3/); a.say({ k: 'leave' }); p.run(0.3); const again = p.add('2910', { delay: 5 }); p.run(0.3); assert.ok(again.room);
});
// every robot with a climber climbs online: out, line up, halfway, wait, a bit back, on, up. HALF=0 or 1 runs every second match
import { ROBOTS } from '#game/robots.js'; import { length } from '#game/climb.js'; import { IN } from '#game/field.js';
const climbers = ROBOTS.filter(r => r.climb).map(r => r.id);
for (let n = 0; n < climbers.length; n += 2) if (!process.env.HALF || +process.env.HALF === n / 2 % 2) for (const [delay, jitter] of [[10, 4], [90, 30]]) group('climb', `${climbers[n]} and ${climbers[n + 1]} climb with a delay of ${delay * 2} ms`, () => {
  const p = party(climbers.slice(n, n + 2), { delay, jitter }, 20 + n); p.bots[0].say({ k: 'start' }); const out = {}, half = {}, worst = {}; if (p.bots[0].me.side === p.bots[1].me.side) { p.bots[0].say({ k: 'move', id: 1, side: 'red', station: 2 }); }
  const brain = (b, t) => { const g = b.game, k = g.side === 'blue' ? 1 : -1, id = b.spec.id; if (!b.mirror?.going) return {}; out[id] ??= t; const e = t - out[id], go = g.sim.tank && k < 0 ? -1 : 1; if (e < 1.6) return { x: (g.sim.tank ? 1 : k) * 0.7 * go * (g.sim.tank ? go : 1) }; if (e < 2) return {}; half[id] ??= g.up > length(b.spec.climb) * 0.45 ? t : undefined; if (!half[id]) return { climb: true }; const h = t - half[id]; return h < 0.5 ? {} : h < 1 ? { x: 1 } : h < 1.3 ? {} : { climb: true }; };
  const see = () => { const f = p.room.f; if (!f) return; for (const b of p.bots) for (const r of f.robots) { const o = b.game.f?.robots.find(q => q.id === r.id); if (!o || !b.mirror?.going) continue; const d = Math.hypot(o.me.x - r.me.x + (o.off?.p[0] ?? 0), o.me.y - r.me.y + (o.off?.p[1] ?? 0)); if (r.up && o.up) worst[b.spec.id] = Math.max(worst[b.spec.id] ?? 0, d / IN); } };
  p.run(38, brain, see); const f = p.room.f, hang = b => b.spec.climb.hang; console.log(`   ${delay}: ${p.bots.map(b => `${b.spec.id} up ${b.game.up.toFixed(2)}, ${f.robots.find(r => r.id === b.game.id).up.toFixed(2)} hab ${b.game.hab}, wrong ${b.mirror.stats.wrong}, jumps ${b.mirror.stats.jumps}, apart ${worst[b.spec.id]?.toFixed(1)} in`).join('; ')}`);
  for (const r of f.robots) { const b = p.bots.find(b => b.game.id === r.id); assert.equal(r.level, b.spec.climb.level, `${b.spec.id} level ${r.level} at up ${r.up} ${JSON.stringify(r.me)}`); assert.ok(hang(b) ? r.up > 0 : r.up === 0); } for (const b of p.bots) { same(p, b); for (const r of f.robots) { const o = b.game.f.robots.find(q => q.id === r.id); assert.ok(Math.abs(o.up - r.up) < 0.02, `${b.spec.id} sees up ${o.up} ${r.up}`); assert.equal(o.hab, r.hab); assert.ok(Math.abs(o.me.y - r.me.y) < 0.03); } }
});
group('climb', 'online, a partner drives on the forks and both score level 3 at the end of the match', () => {
  const p = party(['a13', '1323'], { delay: 35, jitter: 12 }, 50); const [a, b] = p.bots; if (a.me.side !== b.me.side) { a.say({ k: 'move', id: b.me.id, side: a.me.side, station: a.me.station % 3 + 1 }); p.run(0.5); } a.say({ k: 'start' });
  const k = a.me.side === 'blue' ? 1 : -1, d = g => 325.3 + k * g.me.x / IN; let t0, done, late = false; p.run(44, (q, t) => { const g = q.game; if (!q.mirror?.going) return {}; if (t0 === undefined) { t0 = t; } const e = t - t0;
    if (q === a) return e < 1.8 ? { x: k * 0.6 } : e < 2.3 ? {} : g.up > 8.899 && !done ? (b.game.me && d(b.game) < 70 && e > 26 ? (done = t, {}) : {}) : done ? (t - done < 0.5 ? {} : { climb: true }) : { climb: true };
    if (e < 1.4) return { x: k * 0.45 }; if (a.game.up < 8.899 || e < 20) return {}; const z = (a.game.me.z - g.me.z) / IN, far = d(g); return Math.abs(z) > 2 && far > 100 ? { z: Math.sign(z) * 0.25 } : { x: far > 67 ? -k * 0.3 : 0 }; },
    () => { const f = p.room.f; if (f && f.clock > 30 && !late) { late = true; p.room.first -= 5400; for (const q of p.bots) q.mirror.start -= 5400; } });
  const f = p.room.f; console.log('   ', f.robots.map(r => `${r.spec.id} level ${r.level} hab ${r.hab} d ${d(r).toFixed(1)} y ${(r.me.y / IN).toFixed(1)} up ${r.up.toFixed(1)}`).join('; '), 'clock', f.clock.toFixed(0), 'a sees b', (a.game.f.robots.find(r => r.id === b.game.id).me.y / IN).toFixed(1), 'b sees itself', (b.game.me.y / IN).toFixed(1));
  for (const r of f.robots) assert.equal(r.hab, 12); for (const q of p.bots) { same(p, q); assert.equal(q.game.f.hab(a.me.side), 24); assert.ok(Math.abs(q.game.f.robots.find(r => r.id === b.game.id).me.y - f.robots.find(r => r.id === b.game.id).me.y) < 0.03); }
});
