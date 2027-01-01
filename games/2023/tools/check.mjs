// Checks of a robot against the manual, the field and itself. Used by make.mjs and by test/robots.test.js. Inches and degrees, no physics engine.
//   problems(bot, blocks) -> list of sentences. An empty list is a robot that passes.
// A solid is a convex shape: { p: points, n: face normals, e: edge directions }. Two solids are tested along all these axes, and their cross products.
import { tool, values, allowed } from '../../../src/rig.js'; import { DT, ROBOT } from '../../../src/drive.js';
import { AIMS } from '../poses.js'; import { NODES, SHELVES, CHUTES, HALF_W, fieldPieces } from '../field.js'; import { solid } from './blocks.mjs';
const D = Math.PI / 180, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = v => +v.toFixed(1);
export const LIMIT = { start: 54, tall: 78, out: 48, weight: 125, around: 120 }; // manual R104, G106, G107 and R105, R103, R104
export const SIDE = -58.48; // plane of the barrier between community and loading zone, as in field.js
export const BUMP = ROBOT.bumper, CONE = { tall: 12.81, foot: 4.19, mid: 6.4 }, CUBE = { half: 4.75 }; // manual 5.8. Same numbers as in pieces.js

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
const spin = (v, n, a) => { const c = Math.cos(a * D), s = Math.sin(a * D), k = dot(n, v) * (1 - c), x = cross(n, v); return v.map((q, i) => q * c + x[i] * s + n[i] * k); };
/** Moves a solid like the block body of this rig, with the joints at v. */
function carried(rig, body, v, s) {
  let { p, n, e } = s; while (body !== 'base') { const b = rig.bodies[body], a = v[b.joint] ?? 0; if (b.slide) p = p.map(q => q.map((x, i) => x + b.axis[i] * a)); else { p = p.map(q => spin(sub(q, b.at), b.axis, a).map((x, i) => x + b.at[i])); n = n.map(q => spin(q, b.axis, a)); e = e.map(q => spin(q, b.axis, a)); } body = b.on; } return bounds({ p, n, e });
}
/** From robot axes to the field: the robot stands at [x, z] and looks along heading (rad). */
const placed = (s, [x, z], h) => { const c = Math.cos(h), q = Math.sin(h), t = v => [v[0] * c + v[2] * q, v[1], -v[0] * q + v[2] * c]; return bounds({ p: s.p.map(v => { const w = t(v); return [w[0] + x, w[1], w[2] + z]; }), n: s.n.map(t), e: s.e.map(t) }); };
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

/** Everything that is wrong with this robot. bot: as in bots/<id>.json. blocks: the list of the design. */
export function problems(bot, blocks, { say } = {}) {
  const { rig, poses, size } = bot, out = new Map(), bad = (key, text, much = 0) => { const old = out.get(key); if (!old || much > old.much) out.set(key, { text, much }); }, hl = size.l / 2, hw = size.w / 2;
  const list = blocks.map((b, i) => ({ ...hull2(b), body: b.body, hub: b.hub, i })), moving = list.filter(b => b.body !== 'base'), fixed = list.filter(b => b.body === 'base').map(b => Object.assign(bounds(b), { body: 'base' }));
  const bumpers = [[-hl - BUMP, hl + BUMP, -hw - BUMP, -hw], [-hl - BUMP, hl + BUMP, hw, hw + BUMP], [-hl - BUMP, -hl, -hw, hw], [hl, hl + BUMP, -hw, hw]].map(([a, b, c, d]) => bounds(cuboid(a, b, ROBOT.low, ROBOT.high, c, d)));
  if (bot.set.weight > LIMIT.weight) bad('weight', `weighs ${bot.set.weight} lb`); if (2 * (size.l + size.w) > LIMIT.around) bad('around', `the frame is ${2 * (size.l + size.w)} in around`);
  /** One moment: against itself, the floor, the limits, and the field. at: where the robot stands (or nothing). held: the piece in the claw. */
  const moment = (v0, what, { spots = [], held, pick } = {}) => {
    const v = values(rig, v0), here = moving.map(b => Object.assign(carried(rig, b.body, v, b), { body: b.body, hub: b.hub })), sides = new Set();
    for (const b of here) {
      const [[x0, x1], [y0, y1], [z0, z1]] = b.b; if (y0 < 0.05) bad(`${what} floor ${b.body}`, `${what}: ${b.body} is ${r1(-y0)} in in the carpet`, -y0); if (y1 > LIMIT.tall) bad(`${what} tall`, `${what}: ${b.body} is ${r1(y1)} in high`, y1);
      const over = Math.max(x1 - hl, -hl - x0, z1 - hw, -hw - z0); if (over > LIMIT.out) bad(`${what} out`, `${what}: ${b.body} is ${r1(over)} in beyond the frame`, over); [x1 - hl, -hl - x0, z1 - hw, -hw - z0].forEach((e, i) => e > 0.25 && sides.add(i));
      for (const f of fixed) { if (next(rig, b.body, 'base') && (b.hub || f.hub) || !near(b, f)) continue; const d = depth(b, f, 0.1); if (d) bad(`${what} ${b.body} base`, `${what}: ${b.body} is ${r1(d)} in in the frame (block ${list[f.i]?.i})`, d); }
      for (const f of bumpers) if (near(b, f)) { const d = depth(b, f, 0.1); if (d) bad(`${what} ${b.body} bumper`, `${what}: ${b.body} is ${r1(d)} in in the bumper`, d); }
    }
    for (let i = 0; i < here.length; i++) for (let k = i + 1; k < here.length; k++) { const a = here[i], b = here[k]; if (a.body === b.body || nestedIn(rig, a.body, b.body) || next(rig, a.body, b.body) && (a.hub || b.hub) || !near(a, b)) continue; const d = depth(a, b, 0.1); if (d) bad(`${what} ${a.body} ${b.body}`, `${what}: ${a.body} and ${b.body} are ${r1(d)} in in each other`, d); }
    if (sides.size > 1) bad(`${what} sides`, `${what}: extends over ${sides.size} sides`);
    const piece = (held || pick) && pieceAt(rig, held ?? pick, v0);
    if (piece) for (const s of piece) for (const b of [...here, ...fixed]) { if (b.body !== 'base' && grips(rig, held ?? pick, b.body) || !near(s, b)) continue; const d = depth(s, b, 0.6); if (d) bad(`${what} piece ${b.body}`, `${what}: the ${held ?? pick} is ${r1(d)} in in ${b.body}`, d); }
    for (const s of spots) { const all = [...here.map(b => [b, b.body, 0.05]), ...(held && piece || []).map(b => [b, `the ${held}`, 0.3])]; for (const [b, name, least] of all) { const w = placed(b, s.at, s.h); for (const f of FIELD) if (near(w, f)) { const d = depth(w, f, least); if (d) bad(`${what} ${name} ${f.name}`, `${what}: ${name} is ${r1(d)} in in the ${f.name}`, d); } } }
  };
  const stow = poses.stow.ways[0].to;
  // the start: inside the frame, not too tall
  { const v = values(rig, stow); for (const b of moving) { const c = carried(rig, b.body, v, b); if (c.b[1][1] > LIMIT.start) bad('start tall', `the start is ${r1(c.b[1][1])} in high`); const e = Math.max(c.b[0][1] - hl, -hl - c.b[0][0], c.b[2][1] - hw, -hw - c.b[2][0]); if (e > 0.25) bad('start out', `start: ${b.body} is ${r1(e)} in outside of the frame`, e); } for (const b of fixed) { if (b.b[1][1] > LIMIT.start) bad('start tall', `the start is ${r1(b.b[1][1])} in high`); const e = Math.max(b.b[0][1] - hl, -hl - b.b[0][0], b.b[2][1] - hw, -hw - b.b[2][0]); if (e > 0.01) bad('frame', `a block of the frame is ${r1(e)} in outside`, e); } }
  for (const key in poses) poses[key].ways.forEach((w, i) => {
    const name = poses[key].ways.length > 1 ? `${key} ${w.face}°` : key, aim = AIMS[key], kind = /Cone$/.test(key) ? 'cone' : /Cube$/.test(key) ? 'cube' : null, score = aim?.row !== undefined, take = kind && !score && !/^(carry|feed)/.test(key), all = goals(key); for (const k in bot.joints) { const [, , lo, hi] = bot.joints[k]; if (!(w.to[k] >= lo - 0.01 && w.to[k] <= hi + 0.01)) bad(`${name} ${k}`, `${name}: ${k} = ${w.to[k]} is outside of ${lo} to ${hi}`); }
    if (all.length) {
      // the piece is where it must be, for every goal on both sides, and the bumpers do not touch the field
      const t = tool(rig, kind, w.to); for (const g of all) {
        const s = stands(g, w, size), p = onField(s, t.p), d = sub(p, g.at), along = dot(d, g.n), side = d[0] * g.n[2] - d[2] * g.n[0];
        if (Math.abs(side) > (g.kind === 'hybrid' ? 4 : 0.5)) bad(`${name} side`, `${name}: ${r1(side)} in beside the middle`, Math.abs(side));
        if (g.row !== undefined && Math.abs(along) > (poses[key].out > 0.3 ? 30 : 1)) bad(`${name} along`, `${name}: ${r1(along)} in away from the goal`, Math.abs(along));
        if (score && kind === 'cone' && g.row) { const base = p[1] - CONE.mid - g.at[1], lean = Math.acos(clamp(t.up[1], -1, 1)) / D; if (base < 1 || base > 4) bad(`${name} base`, `${name}: the base of the cone is ${r1(base)} in over the pole`); if (lean > 8) bad(`${name} lean`, `${name}: the cone leans ${r1(lean)}°`); }
        if (score && kind === 'cube' && g.row && p[1] - CUBE.half < g.at[1] + 3.1 && !(poses[key].out > 0.3)) bad(`${name} wall`, `${name}: the cube does not come over the wall of the shelf`);
        if (aim === 'shelf') { const want = g.at[1] + (kind === 'cone' ? CONE.mid : CUBE.half); if (Math.abs(p[1] - want) > 1 || Math.abs(along) > 1) bad(`${name} shelf`, `${name}: the claw is ${r1(p[1] - want)} in too high, ${r1(along)} in too far`); }
        if (aim === 'chute' && (along < -6 || along > 8 || p[1] < g.at[1] + 2 || p[1] > g.at[1] + 14)) bad(`${name} chute`, `${name}: the claw is ${r1(along)} in before the chute and ${r1(p[1] - g.at[1])} in over its edge`);
        for (const b of bumpers) { const q = placed(b, s.at, s.h); for (const f of FIELD) if (near(q, f)) { const e = depth(q, f, 0.05); if (e) bad(`${name} bumper ${f.name}`, `${name}: the bumper is ${r1(e)} in in the ${f.name}`, e); } }
      }
    } else if (take) { const t = tool(rig, rig.tools.floor && /^(floor|tip)/.test(key) ? 'floor' : kind, w.to), h = kind === 'cube' ? CUBE.half : key === 'tipCone' ? 2.6 : CONE.mid; if (Math.abs(t.p[1] - h) > 1) bad(`${name} floor`, `${name}: the claw is at ${r1(t.p[1])} in, the piece at ${h} in`); if (key === 'floorCone' && t.up[1] < 0.97) bad(`${name} up`, `${name}: the claw does not take a cone that stands`); if (key === 'tipCone' && Math.abs(t.up[1]) > 0.3) bad(`${name} up`, `${name}: the claw does not take a cone that lies`); }
    // the way there and back. A scoring pose has the piece on the way there, a pickup on the way back
    const carry = kind && poses[`carry${kind === 'cone' ? 'Cone' : 'Cube'}`]?.ways[0].to || stow, few = all.length > 4 ? all.filter((g, n) => g.side === 'red' || n % 3 === 0 || n === all.length / 2 - 1) : all, spots = few.map(g => stands(g, w, size)), early = aim === 'shelf' || aim === 'chute' ? few.map(g => stands(g, w, size, 16)) : spots; // at a substation the driver opens the claw 16 in before, and then drives in
    const ways = score ? [[carry, w.to, kind], [w.to, stow, null]] : take ? [[stow, w.to, null], [w.to, carry, aim ? kind : null]] : [[stow, w.to, null], [w.to, stow, null]];
    moment(w.to, name, { spots, [score || !take ? 'held' : 'pick']: kind }); if (early !== spots) for (const back of [2, 4, 6, 8, 11, 14, 16]) moment(w.to, `driving in for ${name}`, { spots: few.map(g => stands(g, w, size, back)) }); let longest = 0;
    for (const [a, b, held] of ways) { const p = path(bot, a, b); if (p.stuck) bad(`${name} stuck`, `${name}: a joint never arrives`); longest = Math.max(longest, p.at(-1).t); for (const m of p.slice(1, -1)) moment(m.at, `on the way ${a === w.to ? 'back from' : 'to'} ${name}`, { spots: a === stow ? early : spots, held }); }
    say?.(`${name}: ${longest.toFixed(2)} s`); if (longest > 4) bad(`${name} slow`, `${name}: takes ${longest.toFixed(1)} s`);
  });
  return [...out.values()].map(v => v.text);
}
const hull2 = b => { const { p } = solid(b); if (b.size) { const c = Math.cos(b.turn * D), s = Math.sin(b.turn * D), a = [[c, s, 0], [-s, c, 0], [0, 0, 1]]; return { p, n: a, e: a }; } const ax = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[b.along].map(v => v), n = p.length / 2, sides = []; for (let i = 0; i < n / 2; i++) { const e = sub(p[i + 1], p[i]), l = Math.hypot(...e), u = e.map(v => v / l); sides.push(cross(u, ax)); } return { p, n: [ax, ...sides], e: [ax, ...sides.map(u => cross(u, ax))] }; };
const nestedIn = (rig, a, b) => (chain(rig, a).includes(b) || chain(rig, b).includes(a)) && nested(rig, a, b);
/** Bodies that may touch the piece: the tool itself and what hangs on it. */
const grips = (rig, kind, body) => chain(rig, body).includes(rig.tools[kind].body);
/** The piece in the claw: its solids, turned so that its axis points along `up`. */
function pieceAt(rig, kind, at) {
  const t = tool(rig, kind, at); if (!t) return null; const u = t.up ?? [0, 1, 0], x = Math.abs(u[2]) > 0.9 ? [1, 0, 0] : cross(u, [0, 0, 1]), l = Math.hypot(...x), a = x.map(v => v / l), c = cross(a, u), turn = v => a.map((_, i) => a[i] * v[0] + u[i] * v[1] + c[i] * v[2]);
  return PIECE[kind].map(s => bounds({ p: s.p.map(v => turn(v).map((q, i) => q + t.p[i])), n: s.n.map(turn), e: s.e.map(turn) }));
}
