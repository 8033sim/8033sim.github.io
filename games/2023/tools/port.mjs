// A converted design (robot.json and mesh.json of from_design.py) becomes a robot of the sim: places in front of the goals, throws, free ways, and all checks of check.mjs.
//   port(doc, mesh, { make, solve }) -> { bot, mesh, wrong, look }     wrong: faults, such a robot is not written. look: what a designer should see
import { tool, values, carry } from '../../../src/rig.js'; import { Field, grip } from '../game.js'; import { makePiece, air, lands } from '../pieces.js'; import { makeWorld, DT } from '../../../src/drive.js'; import RAPIER from '@dimforge/rapier3d-compat'; import { AIMS } from '../poses.js'; import { IN, STATIONS } from '../field.js';
import { examine, notes, goals, stands, onField, path, BUMP, CONE, CUBE, LIES, LIMIT } from './check.mjs';
await RAPIER.init();
const D = Math.PI / 180, round = (v, n = 2) => +v.toFixed(n) + 0, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = v => round(v, 1), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), copy = v => JSON.parse(JSON.stringify(v));
const BUMPER = [1.5, 6.5]; // bottom and top of the bumper in the kit. The one in the sim ends 3/4 in higher
const OUT = { '0': [1, 0, 0], '180': [-1, 0, 0], '90': [0, 0, -1], '-90': [0, 0, 1] }, RIGHT = { '0': [0, 0, 1], '180': [0, 0, -1], '90': [1, 0, 0], '-90': [-1, 0, 0] };
const SIDE = { 0: 'front', 180: 'rear', 90: 'left', '-90': 'right' };
const kindOf = key => /Cone$/.test(key) ? 'cone' : 'cube', deep = (key, g) => AIMS[key] === 'shelf' ? 7.05 : AIMS[key] === 'chute' ? 3.2 : Math.abs(g.at[0]) - 271.36;

/** The piece at the moment when a robot in front of this goal lets go. more: inches that the robot stands further away. */
function release(bot, key, w, g, more = 0) {
  const kind = kindOf(key), t = tool(bot.rig, w.tool ?? kind, w.to), s = stands(g, { ...w, stand: w.stand + more }, bot.size), c = Math.cos(s.h), q = Math.sin(s.h), turn = v => [v[0] * c + v[2] * q, v[1], -v[0] * q + v[2] * c], way = turn(t.d), out = w.out ?? bot.poses[key].out ?? 0;
  return [kind, { p: onField(s, t.p).map(v => v * IN), v: way.map(v => v * out), q: grip(turn(t.up), way), w: [0, 0, 0] }];
}
/** Would the piece score? The same rule as the Ready light of the game. */
export const scores = (bot, key, w, g, more) => !!Field.prototype.falls.call(null, ...release(bot, key, w, g, more), [{ ...g, pieces: [] }]);
/** The same with the real physics of the sim: it falls, bounces, and comes to rest in the node or not. */
export function falls(bot, key, w, g, more) {
  const [kind, { p, v, q }] = release(bot, key, w, g, more), world = makeWorld(RAPIER), b = makePiece(RAPIER, world, kind, 0), xyz = a => ({ x: a[0], y: a[1], z: a[2] }); let yes = false; b.where = 'field'; b.body.setEnabled(true); b.body.setTranslation(xyz(p), true); b.body.setRotation(q, true); b.body.setLinvel(xyz(v), true);
  for (let i = 0; i < 5 / DT && !yes; i++) { air(b, DT); world.step(); yes = lands(g, b); } world.free(); return yes;
}
/** Places a pose in front of its goal: side and distance come from the tool. */
function place(bot, key, w, room, look) {
  const kind = kindOf(key), g = goals(key)[0], t = tool(bot.rig, w.tool ?? kind, w.to), o = OUT[w.face], r = RIGHT[w.face], reach = dot(t.p, o), side = dot(t.p, r), least = room(w) + deep(key, g), row = AIMS[key]?.row; if (Math.abs(side) > 0.05) w.side = round(side);
  if (w.shot) return; w.stand = round(reach);
  if (row > 0 && kind === 'cone' && t.up[1] < 0.998) { const ok = []; for (let m = -4; m <= 4; m += 0.25) if (w.stand + m >= least - 0.3 && scores(bot, key, w, g, m)) ok.push(m); if (ok.length) w.stand = round(w.stand + (ok[0] + ok.at(-1)) / 2); } // a cone that leans: its open end has to be over the pole
  if (reach >= least - 0.3) return; const miss = least - reach;
  if (row === 0 && miss <= 4 || AIMS[key] === 'chute' && miss <= 5) return w.stand = round(least); // the low spots and the chute are deep enough
  look(`${key}: the tool is ${r1(miss)} in too short: it is ${r1(reach - (room(w) - BUMP - 0.5))} in in front of the frame, needed are ${r1(least - room(w) + BUMP + 0.5)}`); w.stand = round(least);
}
/** Thrown cubes: the robot stands in the middle of the places from where the cube lands. The speed of the design first, then others. One speed for all sides if that works, else each side has its own (way.out). */
function aim(bot, key, ways, room, look) {
  const p = bot.poses[key], g = goals(key).filter(g => g.side === 'blue')[key === 'lowCube' ? 1 : 0], want = ways.reduce((s, w) => s + w.shot, 0) / ways.length, from = w => Math.ceil(room(w) + deep(key, g)), gap = (w, v) => r1(v - room(w) + BUMP + 0.5 - deep(key, g));
  const far = w => 271.36 - Math.abs(STATIONS[0].at[0]) - STATIONS[0].toe + deep(key, g) - room(w); // the robot has to fit between the grid and the charge station
  const span = (w, out) => { p.out = out; let ok = [], run = []; for (let s = from(w); s <= Math.max(from(w) + 12, far(w)); s++) if (scores(bot, key, { ...w, stand: s }, g)) run.push(s); else { if (run.length > ok.length) ok = run; run = []; } return ok.length >= 6 && ok; };
  const near = goals(key).filter(g => g.side === 'blue').slice(0, 3); let best = null;
  for (const set of [ways]) {
    for (const f of [1, 0.95, 1.05, 0.9, 1.1, 0.85, 1.15, 0.8, 1.2, 0.7, 1.3, 1.4, 0.6, 1.5, 1.6]) {
      const out = round((set === ways ? want : set[0].shot) * f), all = set.map(w => span(w, out)); if (!all.every(Boolean)) continue; p.out = out;
      for (const q of [0.5, 0.33, 0.67]) { const at = all.map(l => round(l[0] + q * (l.at(-1) - l[0]))), hits = set.map((w, i) => near.flatMap(g => [-3, -1.5, 0, 1.5, 3].map(m => falls(bot, key, { ...w, stand: at[i] }, g, m))).filter(Boolean).length / 15), least = Math.min(...hits); if (!best || least > best.least + 0.01) best = { least, set, out, all, at, f }; if (least > 0.99) break; }
      if (best?.least > 0.99) break;
    }
    if (best?.least > 0.85) break; // good enough from all sides
  }
  if (ways.length > 1 && !(best?.least > 0.85)) {
    const ok = []; for (const w of ways) { p.ways = [w]; if (aim(bot, key, [w], room, look)) { w.out = p.out; ok.push(w); } else look(`${key} ${w.face}°: left out, no speed is right there`); }
    p.ways = ok.length ? ok : ways; p.out = ok.length ? ok[0].out : round(want); if (ok.length) delete ok[0].out; return !!ok.length;
  }
  if (best?.least > 0.6) {
    const { set, out, all, at, f } = best; p.out = out; p.ways = set; if (f !== 1) look(`${key}: thrown with ${r1(out / 0.3048)} ft/s, the design says ${set.map(w => r1(w.shot / 0.3048)).join(' and ')}`);
    set.forEach((w, i) => { w.stand = at[i]; w.shot = true; look(`${key}${set.length > 1 ? ` ${w.face}°` : ''}: lands from ${gap(w, all[i][0])} to ${gap(w, all[i].at(-1))} in between the frame and the grid`); }); return true;
  }
  p.out = round(want); for (const w of ways) w.stand = from(w); return false;
}
/** A low goal needs no aim. Rollers push the piece out a little, so that the robot does not have to drive its bumper against the grid. slack: it may stand 1 in further away, if there is such a place. */
function push(bot, key, room, look, ways = bot.poses[key].ways, p = bot.poses[key]) {
  const near = goals(key).filter(g => g.side === 'blue').slice(0, 3), old = ways.map(w => w.stand); if (ways.some((w, i) => w.shot || old[i] > room(w) + deep(key, near[0]) + 4)) return;
  for (const slack of [[0, 1], [0]]) for (const more of [7, 6, 5, 4, 3]) for (const out of [1.5, 1.2, 1.8, 2.2]) { p.out = out; const at = ways.map(w => round(room(w) + deep(key, near[0]) + more)); if (ways.every((w, i) => goals(key).every(g => slack.every(m => scores(bot, key, { ...w, stand: at[i] }, g, m))) && near.every(g => [-1.5, 0, 1.5].every(m => falls(bot, key, { ...w, stand: at[i] }, g, m))))) { ways.forEach((w, i) => { w.stand = at[i]; }); return look(`${key}${p === bot.poses[key] ? '' : ` ${p.face}°`}: pushed out with ${out} m/s, ${more} in before the grid`); } }
  delete p.out; look(`${key}: a small push does not bring it in, so the robot drives close to the grid`);
}
/** A robot may need another height than the design: the smallest change of the joints that gives it. */
function refine(bot, key, w, look, solve) {
  const kind = kindOf(key), aim = AIMS[key], t = tool(bot.rig, w.tool ?? kind, w.to), g = goals(key)[0]; if (w.shot || !aim || aim === 'chute' || aim.row === 0 || w.face % 180) return;
  const half = w.lying ? LIES : kind === 'cone' ? CONE.mid : CUBE.half, over = w.lying ? [0, 1.4] : aim === 'shelf' ? [0, 0] : kind === 'cone' ? [1.2, 3.6] : [3.3, 9], low = t.p[1] - half - g.at[1]; if (low >= over[0] - (aim === 'shelf' ? 0.8 : 0) && low <= over[1] + (aim === 'shelf' ? 0.8 : 0)) return;
  const y = g.at[1] + half + clamp(low, ...over), free = Object.keys(bot.joints).filter(k => k !== bot.rig.turret), r = solve(bot.rig, bot.joints, kind, { x: t.p[0], y, pitch: Math.atan2(t.d[1], t.d[0]) / D, near: w.to }, {}, free), most = Math.max(...free.map(k => Math.abs(r.at[k] - w.to[k])));
  if (r.much > 0.1 || most > 15) return look(`${key}: the tool is ${r1(low)} in over the goal and no small change of the joints helps`); look(`${key}: the tool was ${r1(low)} in over the goal, the joints moved up to ${r1(most)}`); w.to = Object.fromEntries(Object.keys(bot.joints).map(k => [k, round(r.at[k] ?? w.to[k])]));
}
/** The joints that move these bodies. */
function drivers(rig, bodies) { const out = new Set(), add = k => { const f = rig.follow.find(f => f.name === k); if (f) Object.keys(f.of).forEach(add); else out.add(k); }; for (let b of bodies) for (; rig.bodies[b]; b = rig.bodies[b].on) add(rig.bodies[b].joint); return out; }
/** Rules for free ways (A hidden slide moves a piece and not a part: it waits only for its own kind.) The joints of a robot all start at the same time, and that is not always free. So one joint waits for another one, or a third one steps aside while a joint passes.
    Tries many rules, keeps the best few, and adds up to three to them for each way. The field counts only on the way back: before that the robot waits with its arm 14 in away. A rule counts only on the way to its pose. */
function plan(bot, x, look, limit = 3200) {
  const { joints, rig } = bot, names = Object.keys(joints).filter(k => k !== rig.turret), hides = k => Object.values(rig.bodies).some(b => b.hidden && b.joint === k), slide = k => rig.slides.includes(k), range = k => joints[k].slice(2), given = rig.rules, ruled = []; let tests = 0, late = false;
  const faults = (m, rules, who) => { let sum = 0; rig.rules = rules; x.run(m, (k, t, much = 1, bodies = []) => { sum += 0.2 + Math.min(much, 5); if (who) for (const b of bodies) who.add(b); }, { every: 12, few: m.there ? 0 : 2 }); rig.rules = given; tests++; return sum; }, same = (a, b) => names.every(k => a[k] === b[k]), made = [];
  const starts = Object.values(bot.poses).flatMap(p => p.ways.map(w => w.to)), halts = (from, to, rules) => { rig.rules = [...given, ...rules]; const p = path(bot, from, to, 1e4); rig.rules = given; return p.stuck; }; // from every pose, not only on the normal ways
  const targets = []; for (const m of x.moves) { const t = targets.find(t => same(t.to, m.to)); if (t) t.moves.push(m); else targets.push({ to: m.to, moves: [m] }); }
  for (const { to, moves } of targets) {
    const t1 = tests, all = rules => moves.reduce((s, m) => s + faults(m, [...given, ...rules]), 0), when = Object.fromEntries(names.map(k => [k, [round(to[k] - 0.02, 3), round(to[k] + 0.02, 3)]])); let beam = [{ n: all([]), rules: [] }]; const first = beam[0].n;
    for (let depth = 0; depth < 3 && beam[0].n > 0 && tests - t1 < limit / 4; depth++) {
      const next = [...beam], left = new Map();
      for (const { rules } of beam) for (const m of moves) {
        const who = new Set(); if (!faults(m, [...given, ...rules], who)) continue; const own = drivers(rig, who), moved = names.filter(k => Math.abs(m.to[k] - m.from[k]) > (slide(k) ? 0.5 : 2)), busy = (K, J) => rules.some(r => r.needs[K] || r.joint === K && r.needs[J]), list = [];
        for (const J of moved) for (const K of names) if (J !== K && hides(J) === hides(K) && !busy(K, J) && own.has(J)) {
          const a = m.from[J], b = m.to[J], [lo, hi] = range(K), c = m.from[K], e = m.to[K], up = e > c;
          if (moved.includes(K)) for (const g of [0, 0.35, 0.7]) for (const f of [1, 0.7, 0.4]) { const from = a + g * (b - a), need = c + f * (e - c); list.push({ joint: J, between: b > a ? [from, range(J)[1] + 1] : [range(J)[0] - 1, from], needs: { [K]: up ? [need - 0.2, hi + 1] : [lo - 1, need + 0.2] }, how: `${J} waits for ${K}` }); }
          if (own.has(K)) for (const [g, h] of [[0, 0.9], [0, 0.5], [0.3, 0.9]]) for (const q of [0, 0.5, 1]) { const mid = lo + q * (hi - lo), wide = (hi - lo) * 0.15, z = [a + g * (b - a), a + h * (b - a)].sort((x, y) => x - y); if (Math.abs(mid - e) < wide && Math.abs(mid - c) < wide) continue; list.push({ joint: J, between: z, needs: { [K]: [Math.max(lo - 1, mid - wide), Math.min(hi + 1, mid + wide)] }, how: `${K} steps aside for ${J}` }); }
        }
        for (const r of list) { if (tests > limit || tests - t1 > limit / 4) { late = true; break; } r.between = r.between.map(v => round(v)); for (const k in r.needs) r.needs[k] = r.needs[k].map(v => round(v)); r.when = when; const set = [...rules, r], key = set.map(q => JSON.stringify([q.joint, q.between, q.needs])).sort().join(); if (left.has(key)) continue; left.set(key, 1); let n = 0; const worst = next.at(-1).n; for (const o of moves) if ((n += faults(o, [...given, ...set])) >= worst && next.length >= 4) break; if (n < first - 0.05 && !starts.some(from => halts(from, to, set))) { next.push({ n: n + set.length * 1e-3, rules: set }); next.sort((p, q) => p.n - q.n).splice(4); } if (next[0].n < 0.01) break; }
        if (next[0].n < 0.01) break;
      }
      if (next[0].n >= beam[0].n) break; beam = next;
    }
    made.push(...beam[0].rules); if (beam[0].rules.length) ruled.push(`to ${Object.keys(bot.poses).filter(k => bot.poses[k].ways.some(w => same(w.to, to))).join(' and ')}: ${beam[0].rules.map(r => r.how).join(', ')}`);
  }
  rig.rules = [...given, ...made.map(({ how, ...r }) => r)]; for (const t of ruled) look(`rule found ${t}`); if (late) look('the search for free ways stopped before it tried everything'); return tests;
}
const more = { free: true, bumper: BUMPER, lean: 30 }; // a cone may lean: the release test of the game decides
/** All checks of a finished robot. Only the field on the way is not a fault: the robot can wait with its arm 14 in before the grid. */
export function review(bot, blocks, x = examine(bot, blocks, more)) {
  const wrong = notes(), list = [], look = t => list.push(t), { rig } = bot;
  for (const k in bot.poses) if (AIMS[k]?.row !== undefined) for (const w of bot.poses[k].ways) {
    const all = goals(k); if (!all.every(g => scores(bot, k, w, g))) { wrong(`${k} release`, `${k}: the ${kindOf(k)} does not score when the robot lets go there`); continue; }
    let good = 0, tries = 0; for (const g of all.filter(g => g.side === 'blue')) for (const m of [-1, 0, 1]) { tries++; good += falls(bot, k, w, g, m); } if (good < tries * 0.5) wrong(`${k} release`, `${k}: only ${good} of ${tries} test drops score in the real physics (the robot stands up to 1 in wrong)`); else if (good < tries) look(`${k}: ${good} of ${tries} test drops score in the real physics`);
  }
  const fouls = new Set(), foul = k => fouls.add(k), first = notes(); x.look(first); for (const [k, v] of first.all) if (/ sides$/.test(k)) foul(k.split(' ').at(-2)); else wrong(k, v.text, v.much); const all = Object.keys(bot.poses).flatMap(k => bot.poses[k].ways.map(w => [k, w.to]));
  for (const m of x.moves) {
    const bad = notes(), t = x.run(m, bad), field = [...bad.all].filter(([k]) => k.startsWith('field')); for (const [k, v] of bad.all) if (/ sides$/.test(k)) foul(m.key); else if (!k.startsWith('field')) wrong(k, v.text, v.much); if (t > 4) wrong(`${m.key} slow`, `${m.name}: takes ${r1(t)} s`); if (!field.length) continue;
    const away = notes(); const room = m.there && m.way.clear || 14; x.run(m, away, { back: room }); if (m.there && goals(m.key).length) x.drive(m.key, m.way, away, room, m.held, m.by); const still = [...away.all].filter(([k]) => k.startsWith('field'));
    if (!still.length) look(`${m.name}: only ${room} in away from the field (${field[0][1].text.replace(/^.*?: /, '')})`); else look(`${m.name}: touches the field, also from 14 in away (${still.sort((a, b) => b[1].much - a[1].much)[0][1].text.replace(/^.*?: /, '')})`);
  }
  for (const [a, from] of all) for (const [b, to] of all) if (a !== b) { const p = path(bot, from, to, 1e4); if (p.stuck) wrong(`stuck ${b}`, `from ${a} to ${b}: a joint never arrives`); }
  if (rig.turret) for (const k of ['stow', ...Object.keys(bot.poses).filter(k => AIMS[k] !== undefined)]) { const [, , lo, hi] = bot.joints[rig.turret], bad = notes(); for (let a = Math.max(-180, lo); a <= Math.min(180, hi); a += 15) x.moment({ ...bot.poses[k].ways[0].to, [rig.turret]: a }, `${k} while the turret turns`, bad); for (const [n, v] of bad.all) if (!/ (sides|piece .*)$/.test(n)) (AIMS[k] === undefined ? look(v.text) : wrong(n, v.text, v.much)); }
  if (fouls.size) look(`a foul in a real match, the robot is over two sides of its frame at the same time: ${[...fouls].join(', ')}`); return { wrong: wrong.list(), look: list };
}
/** Everything about one robot with one choice of the start pose. */
function build(doc, mesh, { make, solve }, stow) {
  const list = [], look = t => list.includes(t) || list.push(t), d = { ...doc, lots: mesh, joints: {}, bodies: doc.bodies, rules: [], angle: 20 }; for (const [k, j] of Object.entries(doc.joints)) d.joints[k] = { ...j };
  d.tools = copy(doc.tools); d.poses = {};
  const side = doc.drive.type === 'tank' && Math.abs(faceOf(doc, '')) === 90; // it drives along its side
  for (const [k, l] of Object.entries(doc.poses)) { const field = AIMS[k] !== undefined; d.poses[k] = { ways: l.map(w => ({ to: w.to, ...(field && { face: doc.turret ? 0 : faceOf(doc, w.state) }), ...(w.shot && { shot: w.shot }), ...(w.tool && { tool: w.tool }), ...(w.lying && { lying: true }) })) }; } if (stow) d.poses.stow = { ways: [{ to: stow }] };
  const { bot, mesh: picture } = make(d), room = w => (w.face % 180 ? bot.size.w : bot.size.l) / 2 + BUMP + 0.5, wrong = notes(), { rig } = bot, ofState = Object.entries(doc.poses).flatMap(([k, l]) => l.map((w, i) => [w.state, k, bot.poses[k].ways[i]])); if (side) look('the front of the design is a side of the sim robot, it drives along x'); bot.pub = 'A design, not a real robot. Sizes, reach and gears from its block CAD.';
  for (const k in bot.poses) if (AIMS[k] !== undefined) {
    if (!rig.turret) for (const w of bot.poses[k].ways) { // the name says one side, the tool looks to another one: believe the tool
      const t = tool(rig, w.tool ?? kindOf(k), w.to), v = w.shot ? t.d : t.p, [best] = [0, 180, 90, -90].sort((a, b) => dot(v, OUT[b]) - dot(v, OUT[a])); if (dot(v, OUT[w.face]) < 0.05 && dot(v, OUT[best]) > 0.05) { look(`${k}: the name of the state does not fit, its tool works to the ${SIDE[best]} of the sim robot. The sim takes that side`); w.face = best; }
    }
    for (const w of bot.poses[k].ways) { refine(bot, k, w, look, solve); place(bot, k, w, room, look); }
    const l = bot.poses[k].ways, hit = l.filter(w => w.shot), set = l.filter(w => !w.shot); // thrown and placed to the same row: the throw, if it is sure. One pose has one speed
    if (hit.length && set.length) { bot.poses[k].ways = hit; const sure = aim(bot, k, hit, room, look) && bot.poses[k].ways.every(w => goals(k).filter(g => g.side === 'blue').every(g => [-1.5, 0, 1.5].every(m => falls(bot, k, w, g, m)))); look(`${k}: the design throws and places, the sim ${sure ? 'throws' : 'places'}`); if (!sure) { bot.poses[k].ways = set; delete bot.poses[k].out; } }
    else if (hit.length && !aim(bot, k, bot.poses[k].ways, room, look)) { wrong(`${k} shot`, `${k}: the thrown cube lands from nowhere, or jumps out again, with every speed from 60 to 160 % of the design`); }
    if (AIMS[k].row !== undefined && bot.poses[k].ways.length > 1) { const good = bot.poses[k].ways.filter(w => goals(k).every(g => scores(bot, k, w, g))); if (good.length && good.length < bot.poses[k].ways.length) { for (const w of bot.poses[k].ways) if (!good.includes(w)) look(`${k} ${w.face}°: left out, the ${kindOf(k)} does not score there (its tip points ${r1(Math.asin(clamp(tool(rig, w.tool ?? kindOf(k), w.to).up[1], -1, 1)) / D)}° up)`); bot.poses[k].ways = good; } }
    if (AIMS[k].row === 0) { const own = bot.poses[k].ways.filter(w => !w.tool); if (own.length) push(bot, k, room, look, own); for (const w of bot.poses[k].ways) if (w.tool) push(bot, k, room, look, [w], w); }
  }
  if (bot.poses.floorCone?.ways.length > 1) { const p = bot.poses.floorCone, name = rig.tools.floor?.pieces?.includes('cone') ? 'floor' : 'cone', good = p.ways.filter(w => tool(rig, name, w.to).up[1] > 0.85); if (good.length && good.length < p.ways.length) { look('floorCone: a way where the tool is upside down is left out'); p.ways = good; } }
  // the rules of the design. A list of states limits a rule to them
  for (const r of doc.rules) {
    const lost = [r.joint, ...Object.keys(r.needs)].filter(k => !bot.joints[k]); if (lost.length) { look(`a rule is left out: the sim moves no ${lost}`); continue; } const one = { joint: r.joint, between: r.between, needs: r.needs };
    if (!r.states) rig.rules.push(one); else for (const [state, k, w] of ofState) if (r.states.includes(state) && bot.poses[k].ways.includes(w)) rig.rules.push({ ...one, needs: Object.fromEntries(Object.entries(r.needs).map(([j, [lo, hi]]) => { const v = w.to[r.joint] > r.between[0] && w.to[r.joint] < r.between[1] ? w.to[j] : undefined; if (v < lo || v > hi) look(`${state}: ${r.joint} waits for ${j} ${lo} to ${hi}, but the pose itself has ${r1(v)}. The rule is made wider`); return [j, v === undefined ? [lo, hi] : [Math.min(lo, v - 0.2), Math.max(hi, v + 0.2)]]; })), when: Object.fromEntries(Object.keys(bot.joints).filter(j => j !== rig.turret).map(j => [j, [round(w.to[j] - 0.02, 3), round(w.to[j] + 0.02, 3)]])) });
  }
  // a floor intake that hands nothing over carries its piece itself, as far up as the piece has room
  for (const kind of doc.keeps ?? []) {
    const C = kind === 'cone' ? 'Cone' : 'Cube', from = bot.poses[`carry${C}`].ways[0].to, down = (bot.poses[`floor${C}`] ?? bot.poses[`tip${C}`]).ways[0].to, x = examine(bot, doc.blocks, more); let to = null;
    for (let f = 0; f < 1 && !to; f += 0.05) { const at = Object.fromEntries(Object.keys(from).map(k => [k, round(from[k] + f * (down[k] - from[k]))])), bad = notes(); x.moment(at, 'carry', bad, { held: kind, by: 'floor' }); if (!bad.list().length) to = Object.fromEntries(Object.keys(from).map(k => [k, round(from[k] + Math.min(1, f + 0.05) * (down[k] - from[k]))])); }
    if (!to) { wrong(`carry ${kind}`, `the floor intake has no place to carry a ${kind}`); to = down; } bot.poses[`carry${C}`].ways.push({ to, tool: 'floor' }); look(`carry${C}: the ${kind} rides in the floor intake with ${Object.keys(to).filter(k => to[k] !== from[k]).map(k => `${k} ${r1(to[k])}`).join(', ')}`);
  }
  if (doc.forks) { // for the game: what a partner drives on, when they are down
    const { body, joint } = doc.forks, v = values(rig, bot.poses.forks.ways[0].to), own = doc.blocks.filter(b => b.body === body), size = b => Math.max(...[0, 1, 2].map(i => Math.max(...b.p.map(p => p[i])) - Math.min(...b.p.map(p => p[i])))), tines = own.filter(b => size(b) > 8 && /tine/.test(b.name)), p = tines.flatMap(b => b.p.map(q => carry(rig, body, v, q, q).p)), w = [0, 180].map(f => [f, Math.max(...p.map(q => q[0] * OUT[f][0]))]).sort((a, b) => b[1] - a[1])[0];
    bot.poses.forks.ways[0].face = w[0]; rig.forks = { body, joint, face: w[0], tip: round(w[1]), top: round(Math.max(...p.map(q => q[1]))), blocks: tines.map(b => ({ body: b.body, p: b.p })) }; look(`forks: down they reach ${r1(w[1] - (w[0] % 180 ? bot.size.w : bot.size.l) / 2 - BUMP)} in over the bumper, top ${r1(rig.forks.top)} in over the floor`);
  }
  // a hand over: the two tools have to meet, and the time has to be enough
  for (const kind of rig.tools.floor?.pieces ?? []) { const C = kind === 'cone' ? 'Cone' : 'Cube', f = bot.poses[`feed${C}`]; if (!f) continue; const to = f.ways[0].to, off = Math.hypot(...tool(rig, 'floor', to).p.map((v, i) => v - tool(rig, kind, to).p[i])); if (off > 3) look(`feed${C}: the two tools are ${r1(off)} in apart, so the ${kind} jumps there`); }
  const x = examine(bot, doc.blocks, more), tests = plan(bot, x, look);
  for (const kind of rig.tools.floor?.pieces ?? []) { const C = kind === 'cone' ? 'Cone' : 'Cube'; for (const k of ['floor', 'tip']) if (bot.poses[k + C] && bot.poses[`feed${C}`]) { const t = path(bot, bot.poses[k + C].ways[0].to, bot.poses[`feed${C}`].ways[0].to, 1000).at(-1).t; if (t + 0.1 > rig.feed) { look(`the hand over needs ${round(t + 0.1)} s, not ${rig.feed}`); rig.feed = round(t + 0.1); } } }
  // how far from the field the arm needs to stay until it is in the pose. 14 in is normal, then nothing is written
  for (const m of x.moves) if (m.there && AIMS[m.key]?.row !== undefined) for (const c of [14, 18, 21, 24, 28, 32]) { let hit = 0; const bad = k => { if (k.startsWith('field')) hit++; }; x.run(m, bad, { back: c }); if (!hit) x.drive(m.key, m.way, bad, c, m.held, m.by); if (hit) continue; if (c > 14) { m.way.clear = c; look(`${m.key}: the arm moves ${c} in before the grid, 14 in is too close`); } break; }
  const r = review(bot, doc.blocks, x); for (const t of r.look) look(t);
  return { bot, mesh: picture, wrong: [...wrong.list(), ...r.wrong], look: list, tests };
}
/** The side of the sim robot that this state works to: front of the kit is -y. */
function faceOf(doc, state) { const words = state.split(' '), k = words.includes('Rear') ? 180 : words.includes('Left') ? 90 : words.includes('Right') ? -90 : 0, base = doc.front ?? 0, a = ((k + base + 540) % 360) - 180; return a === -180 ? 180 : a; }
export function port(doc, mesh, tools) {
  const first = build(doc, mesh, tools, null), travel = (doc.poses.carryCube ?? doc.poses.carryCone)?.[0].to; if (!first.wrong.some(t => /on the way|start/.test(t)) || !travel) return first;
  const second = build(doc, mesh, tools, travel); if (second.wrong.length < first.wrong.length && !second.wrong.some(t => /^(the )?start/.test(t))) { second.look.unshift('the sim starts in Travel and not in Start: it is inside the limits, and its ways are free'); return second; } return first;
}
