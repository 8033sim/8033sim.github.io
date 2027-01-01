// Checks of a robot against the manual, the field and itself. Used by make.mjs and by test/robots.test.js. Inches and degrees, no physics engine.
//   problems(bot, blocks) -> list of sentences. An empty list is a robot that passes.
// A solid is a convex shape: { p: points, n: face normals, e: edge directions }. Two solids are tested along all these axes, and their cross products.
import { tool, values, allowed, carry } from '../../../src/rig.js'; import { DT, ROBOT } from '../../../src/drive.js';
import { AIMS } from '../poses.js'; import { NODES, SHELVES, CHUTES, HALF_W, fieldPieces } from '../field.js'; import { solid } from './blocks.mjs';
const D = Math.PI / 180, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = v => +v.toFixed(1);
export const LIMIT = { start: 54, tall: 78, out: 48, weight: 125, around: 120 }; // manual R104, G106, G107 and R105, R103, R104
export const SIDE = -58.48; // plane of the barrier between community and loading zone, as in field.js
export const BUMP = ROBOT.bumper, CONE = { tall: 12.81, foot: 4.19, mid: 6.4 }, CUBE = { half: 4.75 }, LIES = 2.6; // manual 5.8. Same numbers as in pieces.js. LIES: middle of a cone that lies

// --- solids
const unique = list => { const out = []; for (const v of list) { const l = Math.hypot(...v); if (l < 1e-6) continue; const q = v.map(x => x / l); if (!out.some(o => Math.abs(dot(o, q)) > 0.99999)) out.push(q); } return out; };
/** A solid from its corners: every plane through 3 of them that has all others on one side is a face. */
export function hull(p) {
  const n = [], many = p.length;
  for (let i = 0; i < many; i++) for (let j = i + 1; j < many; j++) for (let k = j + 1; k < many; k++) { const a = cross(sub(p[j], p[i]), sub(p[k], p[i])), l = Math.hypot(...a); if (l < 1e-6) continue; const u = a.map(v => v / l), d = dot(u, p[i]); let lo = 0, hi = 0; for (const q of p) { const e = dot(u, q) - d; lo = Math.min(lo, e); hi = Math.max(hi, e); } if (lo > -1e-4 || hi < 1e-4) n.push(u); }
  const f = unique(n), e = []; for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) e.push(cross(f[i], f[j])); return { p, n: f, e: unique(e) };
}
const cuboid = (x0, x1, y0, y1, z0, z1) => ({ p: [x0, x1].flatMap(x => [y0, y1].flatMap(y => [z0, z1].map(z => [x, y, z]))), n: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], e: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] });
const ring = (r, y, n = 10) => Array.from({ length: n }, (_, i) => [r * Math.cos(i * 2 * Math.PI / n), y, r * Math.sin(i * 2 * Math.PI / n)]);
/** The pieces around their middle. Cone: a square foot and a round body, tip up. */
export const PIECE = { cone: [cuboid(-4.19, 4.19, -6.4, -5.5, -4.19, 4.19), hull([...ring(3.2, -5.5), ...ring(0.9, 6.4)])], cube: [cuboid(-4.5, 4.5, -4.5, 4.5, -4.5, 4.5)] }; // the cube is soft: 1/4 in less on each side
const range = (p, a) => { let lo = Infinity, hi = -Infinity; for (const q of p) { const v = dot(q, a); if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
/** How deep two solids are in each other, 0 if they are apart. */
export function depth(a, b, least = 0) {
  let most = Infinity; const test = u => { const [a0, a1] = range(a.p, u), [b0, b1] = range(b.p, u); most = Math.min(most, a1 - b0, b1 - a0); return most > least; };
  for (const u of a.n) if (!test(u)) return 0; for (const u of b.n) if (!test(u)) return 0;
  for (const u of a.e) for (const v of b.e) { const c = cross(u, v), l = Math.hypot(...c); if (l > 1e-4 && !test(c.map(q => q / l))) return 0; } return most;
}
const bounds = s => { s.b = [0, 1, 2].map(i => { let lo = Infinity, hi = -Infinity; for (const q of s.p) { if (q[i] < lo) lo = q[i]; if (q[i] > hi) hi = q[i]; } return [lo, hi]; }); return s; }, near = (a, b) => a.b.every(([lo, hi], i) => lo < b.b[i][1] && hi > b.b[i][0]);
/** From robot axes to the field: the robot stands at [x, z] and looks along heading (rad). */
const placed = (s, [x, z], h) => { const c = Math.cos(h), q = Math.sin(h), t = v => [v[0] * c + v[2] * q, v[1], -v[0] * q + v[2] * c]; return bounds({ p: s.p.map(v => { const w = t(v); return [w[0] + x, w[1], w[2] + z]; }), get n() { const q = s.n.map(t); Object.defineProperty(this, 'n', { value: q }); return q; }, get e() { const q = s.e.map(t); Object.defineProperty(this, 'e', { value: q }); return q; } }); };
const FIELD = fieldPieces().filter(p => p.solid).map(p => Object.assign(bounds(p.kind === 'box' ? cuboid(p.x0, p.x1, p.y0, p.y1, p.z0, p.z1) : hull(p.points)), { name: p.name }));
// the shelves of the double substations are out
for (const s of goals('shelf')) FIELD.push(Object.assign(bounds(cuboid(s.at[0] - s.half[0], s.at[0] + s.half[0], s.at[1] - 0.5, s.at[1], s.at[2] - s.half[1], s.at[2] + s.half[1])), { name: 'shelf' }));

// --- how the robot moves
/** All joints from one pose to another, like the sim moves them. Gives a list of moments { t, at }. */
export function path(bot, from, to, every = 6) {
  const j = Object.fromEntries(Object.keys(bot.joints).map(k => [k, { at: from[k], v: 0 }])), out = [{ t: 0, at: { ...from } }]; let t = 0;
  for (let i = 1; t < 6; i++) {
    const now = Object.fromEntries(Object.entries(j).map(([k, q]) => [k, q.at])), goal = allowed(bot.rig, now, to); t += DT; let still = true;
    for (const k in j) { const q = j[k], [most, acc, lo, hi] = bot.joints[k], e = clamp(goal[k], lo, hi) - q.at, want = Math.sign(e) * Math.min(most, Math.sqrt(1.6 * acc * Math.abs(e))); q.v += clamp(want - q.v, -acc * DT, acc * DT); if (Math.abs(e) < 0.02 && Math.abs(q.v) < 2 * acc * DT) { q.at += e; q.v = 0; } else q.at += q.v * DT; if (Math.abs(to[k] - q.at) > 0.02) still = false; }
    if (still || i % every === 0) out.push({ t, at: Object.fromEntries(Object.entries(j).map(([k, q]) => [k, q.at])) }); if (still) return out;
  }
  return Object.assign(out, { stuck: true });
}
/** The goals of a pose: places with the normal to the robot, for both sides. */
export function goals(key) { const aim = AIMS[key]; if (aim === 'shelf') return SHELVES.map(s => ({ ...s, at: [s.at[0], s.at[1], s.in + 0.7 * (s.at[2] - s.in)] })); /* like in game.js: the human player stops the shelf at 0.7 of its way. A robot cannot stand in front of the end */ if (aim === 'chute') return CHUTES; return aim ? NODES.filter(n => n.row === aim.row && (n.kind === 'hybrid' || n.kind === aim.piece)) : []; }
/** Where the robot stands in front of a goal: place of its middle [x, z] and heading. */
export function stands(g, w, size, back = 0) {
  const face = w.face * D, h = Math.atan2(g.n[2], -g.n[0]) - face, r = [g.n[2], -g.n[0]], far = w.stand + back; /* r: to the right, looking at the goal */ let x = g.at[0] + g.n[0] * far - r[0] * (w.side ?? 0), z = g.at[2] + g.n[2] * far - r[1] * (w.side ?? 0);
  if (g.n[0]) { const half = (w.face % 180 ? size.l : size.w) / 2 + BUMP + 0.3, [lo, hi] = g.row === undefined ? [-HALF_W, SIDE - 0.25] : [SIDE, HALF_W]; z = clamp(z, lo + half, hi - half); } // the guardrail and the barrier hold it: outer nodes and shelves
  return { at: [x, z], h };
}
/** A point of the robot on the field. */
export const onField = (s, p) => [s.at[0] + p[0] * Math.cos(s.h) + p[2] * Math.sin(s.h), p[1], s.at[1] - p[0] * Math.sin(s.h) + p[2] * Math.cos(s.h)];

const chain = (rig, a) => { const out = [a]; while (a !== 'base') out.push(a = rig.bodies[a].on); return out; };
/** Two bodies that only slide on each other are inside each other on purpose. */
const nested = (rig, a, b) => { const [u, v] = chain(rig, a).includes(b) ? [a, b] : [b, a]; for (let q = u; q !== v; q = rig.bodies[q].on) { if (q === 'base' || !rig.bodies[q].slide) return false; } return true; };
const next = (rig, a, b) => rig.bodies[a]?.on === b || rig.bodies[b]?.on === a;

/** What can go wrong with a robot, in parts: look(bad) tests each pose, moves is the list of ways between the poses, run(move, bad) tests one of them. bad(key, text, much, bodies) collects the sentences.
    lean: degrees that a cone may lean over a pole.
    free: pairs of blocks that overlap in the start pose do not count (converted robots: the exact check of the kit has seen them, here a tube is not hollow). bumper: bottom and top. few: only so many places on the field. */
export function examine(bot, blocks, { free = false, bumper = [ROBOT.low, ROBOT.high], lean: most = 8 } = {}) {
  const touch = free ? 0.2 : 0.1, upright = free ? 0.85 : 0.97; // converted parts are a little rough
  const { rig, poses, size } = bot, hl = size.l / 2, hw = size.w / 2, list = blocks.map((b, i) => Object.assign(hull2(b), { body: b.body, hub: b.hub, name: b.name, i })), fixed = list.filter(b => b.body === 'base').map(bounds), skip = new Set();
  const groups = Object.keys(rig.bodies).map(body => ({ body, list: list.filter(b => b.body === body) })).filter(g => g.list.length), pairs = []; for (let i = 0; i < groups.length; i++) for (let k = i + 1; k < groups.length; k++) if (!nestedIn(rig, groups[i].body, groups[k].body)) pairs.push([i, k, next(rig, groups[i].body, groups[k].body)]);
  const bumpers = [[-hl - BUMP, hl + BUMP, -hw - BUMP, -hw], [-hl - BUMP, hl + BUMP, hw, hw + BUMP], [-hl - BUMP, -hl, -hw, hw], [hl, hl + BUMP, -hw, hw]].map(([a, b, c, d]) => bounds(cuboid(a, b, ...bumper, c, d))), base = around(fixed);
  /** The moving blocks with the joints at v0, by body. */
  const pose = v0 => { const v = values(rig, v0); return groups.map(g => { const m = frame(rig, g.body, v), l = g.list.map(b => m(b)); return { body: g.body, list: l, b: around(l) }; }); };
  const label = b => b.name ? `${b.body} (${b.name.replace(/^.*?: /, '')})` : b.body, overlaps = (here, on, all = false) => {
    for (const [i, k, joined] of pairs) { const A = here[i], B = here[k]; if (near(A, B)) for (const a of A.list) if (near(a, B)) for (const b of B.list) { if (joined && (a.hub || b.hub) || !near(a, b) || skip.has(a.i * 4096 + b.i)) continue; const d = depth(a, b, all ? 0 : touch); if (d) on(a, b, d); } }
    for (const A of here) if (near(A, { b: base })) for (const a of A.list) for (const f of fixed) { if (next(rig, A.body, 'base') && (a.hub || f.hub) || !near(a, f) || skip.has(a.i * 4096 + f.i)) continue; const d = depth(a, f, all ? 0 : touch); if (d) on(a, f, d); }
  };
  if (free) overlaps(pose(poses.stow.ways[0].to), (a, b) => skip.add(a.i * 4096 + b.i), true);
  const close = new Map(), around_ = s => { const k = `${s.at}`; if (!close.has(k)) close.set(k, FIELD.filter(f => f.b[0][0] < s.at[0] + 75 && f.b[0][1] > s.at[0] - 75 && f.b[2][0] < s.at[1] + 75 && f.b[2][1] > s.at[1] - 75)); return close.get(k); };
  /** One moment: against itself, the floor, the limits, and the field. spots: where the robot stands. held: the piece in the claw. pick: the piece that waits there. */
  const moment = (v0, what, bad, { spots = [], held, pick, by = held ?? pick, give } = {}) => { // by: the tool that holds the piece. give: the floor intake takes it back, its rollers may touch it
    const here = pose(v0), sides = new Set(), all = here.flatMap(g => g.list);
    for (const { body, b: [[x0, x1], [y0, y1], [z0, z1]], list } of here) {
      if (y0 < 0.05) bad(`${what} floor ${body}`, `${what}: ${body} is ${r1(-y0)} in in the carpet`, -y0, [body]); if (y1 > LIMIT.tall) bad(`${what} tall`, `${what}: ${body} is ${r1(y1)} in high`, y1, [body]);
      const over = Math.max(x1 - hl, -hl - x0, z1 - hw, -hw - z0); if (over > LIMIT.out) bad(`${what} out`, `${what}: ${body} is ${r1(over)} in beyond the frame`, over, [body]); [x1 - hl, -hl - x0, z1 - hw, -hw - z0].forEach((e, i) => e > 0.25 && sides.add(i));
      if (y0 < bumper[1] && over > 0) for (const b of list) for (const f of bumpers) if (near(b, f)) { const d = depth(b, f, free ? 0.3 : 0.1); if (d) bad(`${what} ${body} bumper`, `${what}: ${label(b)} is ${r1(d)} in in the bumper`, d, [body]); }
    }
    overlaps(here, (a, b, d) => b.body === 'base' ? bad(`${what} ${a.body} base`, `${what}: ${label(a)} is ${r1(d)} in in the frame (${b.name ?? `block ${b.i}`})`, d, [a.body]) : bad(`${what} ${a.body} ${b.body}`, `${what}: ${label(a)} and ${label(b)} are ${r1(d)} in in each other`, d, [a.body, b.body]));
    if (sides.size > 1) bad(`${what} sides`, `${what}: extends over ${sides.size} sides`);
    const kind = held ?? pick, piece = kind && pieceAt(rig, kind, v0, by);
    if (piece) for (const s of piece) for (const b of [...all, ...fixed]) { if (!near(s, b) || b.body !== 'base' && grips(rig, by, b.body) || give && /roller|wheel/.test(b.name) && grips(rig, 'floor', b.body)) continue; const d = depth(s, b, 0.6); if (d) bad(`${what} piece ${b.body}`, `${what}: the ${kind} is ${r1(d)} in in ${label(b)}`, d, [b.body, rig.tools[by].body]); }
    if (!spots.length) return; const far = all.filter(({ b: [x, , z] }) => x[0] < -hl - BUMP || x[1] > hl + BUMP || z[0] < -hw - BUMP || z[1] > hw + BUMP).map(b => [b, b.body, 0.05]), out = [...far, ...(held && piece || []).map(b => [b, `the ${held}`, 0.3])]; // what stays over the bumpers can not touch the field
    for (const s of spots) { const field = around_(s); for (const [b, name, least] of out) { const w = placed(b, s.at, s.h); for (const f of field) if (near(w, f)) { const d = depth(w, f, least); if (d) bad(`field ${what} ${name} ${f.name}`, `${what}: ${name} is ${r1(d)} in in the ${f.name}`, d, [b.body ?? rig.tools[by].body]); } } }
  };
  const stow = poses.stow.ways[0].to, moves = [], name = (key, w) => poses[key].ways.length > 1 ? `${key} ${w.face === undefined ? `way ${poses[key].ways.indexOf(w) + 1}` : `${w.face}°`}` : key, kindOf = key => /Cone$/.test(key) ? 'cone' : /Cube$/.test(key) ? 'cube' : null;
  const carry = (kind, i, by) => { const w = poses[`carry${kind === 'cone' ? 'Cone' : 'Cube'}`]?.ways.filter(w => w.tool === by); return (w?.[i] ?? w?.[0])?.to ?? stow; }, // like game.js: each side has its own way to carry, if there are as many
    few = key => { const all = goals(key); return all.length > 4 ? all.filter((g, n) => g.side === 'red' || n % 3 === 0 || n === all.length / 2 - 1) : all; };
  for (const key in poses) for (const [i, w] of poses[key].ways.entries()) {
    const aim = AIMS[key], kind = kindOf(key), score = aim?.row !== undefined, take = kind && !score && !/^(carry|feed)/.test(key), at = back => few(key).map(g => stands(g, w, size, back)), hand = take && !aim && poses[`feed${key.slice(-4)}`] && rig.tools.floor?.pieces?.includes(kind) ? poses[`feed${key.slice(-4)}`].ways[0].to : null;
    const low = rig.tools.floor?.pieces?.includes(kind), keeps = low && !poses[`feed${key.slice(-4)}`], add = (from, to, held, spots, there, by = held) => moves.push({ key, way: w, name: `${there ? 'to' : 'back from'} ${name(key, w)}`, from, to, held, by, spots, there }), early = aim === 'shelf' || aim === 'chute' ? at(16) : at(0); // at a substation the driver opens the claw 16 in before, and then drives in
    if (score && w.tool) { for (const from of keeps ? [carry(kind, i, 'floor')] : [poses[`feed${key.slice(-4)}`].ways[0].to, ...['floor', 'tip'].flatMap(k => poses[k + key.slice(-4)]?.ways ?? []).map(w => w.to)]) add(from, w.to, kind, at(0), true, 'floor'); if (!keeps) add(carry(kind, i), poses[`feed${key.slice(-4)}`].ways[0].to, kind, [], false), moves.at(-1).give = true; add(w.to, stow, null, at(0), false); } // the piece stays in the floor intake, or the claw gives it back in the hand over pose
    else if (score) add(carry(kind, i), w.to, kind, at(0), true), add(w.to, stow, null, at(0), false); else if (take) { add(stow, w.to, null, early, true); if (low && keeps && !aim) add(w.to, carry(kind, i, 'floor'), kind, [], false, 'floor'); else if (hand) add(w.to, hand, null, [], false), add(hand, carry(kind, i), null, [], false); else add(w.to, carry(kind, i), aim ? kind : null, at(0), false); } else if (key !== 'stow') add(stow, w.to, null, [], true), add(w.to, stow, null, [], false);
  }
  /** One way between two poses. Gives its time in seconds. back: the robot stands so much further away. */
  const run = (m, bad, { every = 6, back = 0, few: some = 99 } = {}) => { const p = path(bot, m.from, m.to, every), spots = back ? few(m.key).map(g => stands(g, m.way, size, back)) : m.spots.slice(0, some); if (p.stuck) bad(`${m.name} stuck`, `on the way ${m.name}: a joint never arrives`, 9); for (const q of p.slice(1, -1)) moment(q.at, `on the way ${m.name}`, bad, { spots, held: m.held, by: m.by, give: m.give }); return p.at(-1).t; };
  /** The robot drives in with its tool in the pose. */
  const drive = (key, w, bad, far = 16, held, by = held) => { for (const back of [2, 4, 6, 8, 11, 14, 16, 18, 21, 24, 28, 32]) if (back <= far) moment(w.to, `driving in for ${name(key, w)}`, bad, { spots: few(key).map(g => stands(g, w, size, back)), held, by }); };
  const look = bad => {
    if (bot.set.weight > LIMIT.weight) bad('weight', `weighs ${bot.set.weight} lb`); if (2 * (size.l + size.w) > LIMIT.around) bad('around', `the frame is ${2 * (size.l + size.w)} in around`);
    // the start: inside the frame, not too tall
    for (const c of pose(stow)) { if (c.b[1][1] > LIMIT.start) bad('start tall', `the start is ${r1(c.b[1][1])} in high`); const e = Math.max(c.b[0][1] - hl, -hl - c.b[0][0], c.b[2][1] - hw, -hw - c.b[2][0]); if (e > 0.25) bad('start out', `start: ${c.body} is ${r1(e)} in outside of the frame`, e); } for (const b of fixed) { if (b.b[1][1] > LIMIT.start) bad('start tall', `the start is ${r1(b.b[1][1])} in high`); const e = Math.max(b.b[0][1] - hl, -hl - b.b[0][0], b.b[2][1] - hw, -hw - b.b[2][0]); if (e > (free ? 0.25 : 0.01)) bad('frame', `a block of the frame is ${r1(e)} in outside${b.name ? ` (${b.name})` : ''}`, e); }
    for (const key in poses) for (const w of poses[key].ways) {
      const what = name(key, w), aim = AIMS[key], kind = kindOf(key), score = aim?.row !== undefined, take = kind && !score && !/^(carry|feed)/.test(key), all = goals(key); for (const k in bot.joints) { const [, , lo, hi] = bot.joints[k]; if (!(w.to[k] >= lo - 0.01 && w.to[k] <= hi + 0.01)) bad(`${what} ${k}`, `${what}: ${k} = ${w.to[k]} is outside of ${lo} to ${hi}`); }
      if (all.length) {
        // the piece is where it must be, for every goal on both sides, and the bumpers do not touch the field
        const t = tool(rig, w.tool ?? kind, w.to), flies = w.shot, thrown = (w.out ?? poses[key].out) > 0.3; for (const g of all) {
          const s = stands(g, w, size), p = onField(s, t.p), d = sub(p, g.at), along = dot(d, g.n), side = d[0] * g.n[2] - d[2] * g.n[0];
          if (Math.abs(side) > (g.kind === 'hybrid' ? 4 : 0.5)) bad(`${what} side`, `${what}: ${r1(side)} in beside the middle`, Math.abs(side));
          if (g.row !== undefined && !flies && Math.abs(along) > (thrown ? 30 : !g.row ? 4 : kind === 'cone' ? 1 + Math.hypot(t.up[0], t.up[2]) * CONE.mid : 1)) bad(`${what} along`, `${what}: ${r1(along)} in away from the goal`, Math.abs(along));
          if (score && kind === 'cone' && g.row) { const low = p[1] - CONE.mid - g.at[1], lean = Math.acos(clamp(t.up[1], -1, 1)) / D; if (low < 1 || low > 4) bad(`${what} base`, `${what}: the base of the cone is ${r1(low)} in over the pole`); if (lean > most) bad(`${what} lean`, `${what}: the cone leans ${r1(lean)}°`); }
          if (score && kind === 'cube' && g.row && !flies && p[1] - CUBE.half < g.at[1] + 3.1 && !thrown) bad(`${what} wall`, `${what}: the cube does not come over the wall of the shelf`);
          if (aim === 'shelf') { const want = g.at[1] + (w.lying ? LIES : kind === 'cone' ? CONE.mid : CUBE.half); if (Math.abs(p[1] - want) > (w.lying ? 2.2 : 1) || Math.abs(along) > 1) bad(`${what} shelf`, `${what}: the claw is ${r1(p[1] - want)} in too high, ${r1(along)} in too far`); if (kind === 'cone' && (w.lying ? Math.abs(t.up[1]) > 0.35 : t.up[1] < 0.8)) bad(`${what} up`, `${what}: the claw does not take a cone that ${w.lying ? 'lies' : 'stands'}`); }
          if (aim === 'chute' && (along < -6 || along > 8 || p[1] < g.at[1] + 2 || p[1] > g.at[1] + 14)) bad(`${what} chute`, `${what}: the claw is ${r1(along)} in before the chute and ${r1(p[1] - g.at[1])} in over its edge`);
          for (const b of bumpers) { const q = placed(b, s.at, s.h); for (const f of FIELD) if (near(q, f)) { const e = depth(q, f, 0.05); if (e) bad(`${what} bumper ${f.name}`, `${what}: the bumper is ${r1(e)} in in the ${f.name}`, e); } }
        }
      } else if (take) { const t = tool(rig, rig.tools.floor?.pieces?.includes(kind) ? 'floor' : kind, w.to), h = kind === 'cube' ? CUBE.half : key === 'tipCone' ? LIES : CONE.mid, much = key === 'tipCone' ? 2.2 : 1; if (Math.abs(t.p[1] - h) > much) bad(`${what} floor`, `${what}: the claw is at ${r1(t.p[1])} in, the piece at ${h} in`); if (key === 'floorCone' && t.up[1] < upright) bad(`${what} up`, `${what}: the claw does not take a cone that stands`); if (key === 'tipCone' && Math.abs(t.up[1]) > 0.35) bad(`${what} up`, `${what}: the claw does not take a cone that lies`); }
      moment(w.to, what, bad, { spots: few(key).map(g => stands(g, w, size)), [score || !take ? 'held' : 'pick']: take && !aim && rig.tools.floor?.pieces?.includes(kind) ? null : kind === 'cone' && /^(carry|feed)/.test(key) || !/^feed/.test(key) ? kind : null, ...(w.tool && { by: w.tool }) }); if (aim === 'shelf' || aim === 'chute') drive(key, w, bad);
    }
  };
  return { look, moves, run, drive, moment, pose };
}
/** A collector of sentences: the worst one for each fault. */
export const notes = () => { const out = new Map(), bad = (key, text, much = 0) => { const old = out.get(key); if (!old || much > old.much) out.set(key, { text, much }); }; bad.list = () => [...out.values()].map(v => v.text); bad.sum = () => [...out.values()].reduce((s, v) => s + 1 + Math.min(v.much, 20) * 0.1, 0); bad.all = out; return bad; };
/** Everything that is wrong with this robot. bot: as in bots/<id>.json. blocks: the list of the design. */
export function problems(bot, blocks, { say, ...more } = {}) {
  const x = examine(bot, blocks, more), bad = notes(); x.look(bad); const time = {};
  for (const m of x.moves) { const t = x.run(m, bad), what = m.name.replace(/^(to|back from) /, ''); time[what] = Math.max(time[what] ?? 0, t); if (t > 4) bad(`${what} slow`, `${what}: takes ${t.toFixed(1)} s`); } for (const k in time) say?.(`${k}: ${time[k].toFixed(2)} s`); return bad.list();
}
const around = list => [0, 1, 2].map(i => { let lo = Infinity, hi = -Infinity; for (const s of list) { if (s.b[i][0] < lo) lo = s.b[i][0]; if (s.b[i][1] > hi) hi = s.b[i][1]; } return [lo, hi]; });
/** Moves solids like the block body of this rig, with the joints at v. Normals and edges only when somebody asks. */
function frame(rig, body, v) {
  const o = carry(rig, body, v, [0, 0, 0], [1, 0, 0]), X = o.d, Y = carry(rig, body, v, [0, 0, 0], [0, 1, 0]).d, Z = carry(rig, body, v, [0, 0, 0], [0, 0, 1]).d, t = o.p, d = a => [X[0] * a[0] + Y[0] * a[1] + Z[0] * a[2], X[1] * a[0] + Y[1] * a[1] + Z[1] * a[2], X[2] * a[0] + Y[2] * a[1] + Z[2] * a[2]];
  return s => bounds({ p: s.p.map(q => { const r = d(q); r[0] += t[0]; r[1] += t[1]; r[2] += t[2]; return r; }), get n() { const q = s.n.map(d); Object.defineProperty(this, 'n', { value: q }); return q; }, get e() { const q = s.e.map(d); Object.defineProperty(this, 'e', { value: q }); return q; }, body: s.body, hub: s.hub, name: s.name, i: s.i });
}
/** The solid of a block: a box, a round part, or a prism from its points (the first half is one end, the second half the other end, both in the same order). */
function hull2(b) {
  if (b.p) { const n = b.p.length / 2, ax = sub(b.p[n], b.p[0]).map((v, _, a) => v / Math.hypot(...a)), e = []; for (let i = 0; i < n; i++) e.push(sub(b.p[(i + 1) % n], b.p[i])); const edges = unique(e); return { p: b.p, n: [ax, ...edges.map(u => cross(u, ax))], e: [ax, ...edges] }; }
  const { p } = solid(b); if (b.size) { const c = Math.cos(b.turn * D), s = Math.sin(b.turn * D), a = [[c, s, 0], [-s, c, 0], [0, 0, 1]]; return { p, n: a, e: a }; } const ax = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[b.along].map(v => v), n = p.length / 2, sides = []; for (let i = 0; i < n / 2; i++) { const e = sub(p[i + 1], p[i]), l = Math.hypot(...e), u = e.map(v => v / l); sides.push(cross(u, ax)); } return { p, n: [ax, ...sides], e: [ax, ...sides.map(u => cross(u, ax))] }; }
const nestedIn = (rig, a, b) => (chain(rig, a).includes(b) || chain(rig, b).includes(a)) && nested(rig, a, b);
/** Bodies that may touch the piece: the tool itself and what hangs on it. */
const grips = (rig, kind, body) => { let b = rig.tools[kind].body; while (rig.bodies[b]?.hidden) b = rig.bodies[b].on; return chain(rig, body).includes(b); }; // hidden: a slide for a piece in a crate, the crate itself is the tool
/** The piece in the claw: its solids, turned so that its axis points along `up`. */
function pieceAt(rig, kind, at, by = kind) {
  const t = tool(rig, by, at); if (!t) return null; const u = t.up ?? [0, 1, 0], x = Math.abs(u[2]) > 0.9 ? [1, 0, 0] : cross(u, [0, 0, 1]), l = Math.hypot(...x), a = x.map(v => v / l), c = cross(a, u), turn = v => a.map((_, i) => a[i] * v[0] + u[i] * v[1] + c[i] * v[2]);
  return PIECE[kind].map(s => bounds({ p: s.p.map(v => turn(v).map((q, i) => q + t.p[i])), n: s.n.map(turn), e: s.e.map(turn) }));
}
