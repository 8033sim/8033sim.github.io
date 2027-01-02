// Cones, cubes, arm, human players, auto align, auto balance, points and match clock on top of the driving physics. No graphics here.
// Simplified: the driver also drives in the first 15 s, as in the sandstorm of our 2019 sim. A real robot is alone in auto. There is no pause between auto and teleop.
import { IN, HALF_L, HALF_W, NODES, SHELVES, CHUTES, MARKS, STATIONS, inside, fieldPieces } from './field.js';
import { DT, ROBOT } from '../../src/drive.js';
import { tool, allowed, carry, values } from '../../src/rig.js';
import { under } from '../../src/room.js';
import { CONE, CUBE, makePiece, air, fly, lands, rest, lying } from './pieces.js';
import { Balance } from './balance.js';
import { MATCH, AUTO, END, MOBILITY, counts, grids, station, coop, ranking } from './score.js';
export { MATCH, AUTO, END };

const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const rot = (q, [a, b, c]) => { const { x, y, z, w } = q, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
const xyz = v => ({ x: v[0], y: v[1], z: v[2] }), arr = v => [v.x, v.y, v.z], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z }), ZERO = [0, 0, 0], LEVEL = { x: 0, y: 0, z: 0, w: 1 }, AWAY = [0, -5, 0];
/** The turn of a piece in a gripper: its y axis is up, its x axis is way, made square to up. */
export function grip(up, way) {
  const y = up.map(v => v / Math.hypot(...up)), k = dot(way, y); let x = way.map((v, i) => v - y[i] * k); if (Math.hypot(...x) < 0.05) x = Math.abs(y[0]) < 0.9 ? [1 - y[0] * y[0], -y[0] * y[1], -y[0] * y[2]] : [-y[1] * y[0], 1 - y[1] * y[1], -y[1] * y[2]];
  const l = Math.hypot(...x); x = x.map(v => v / l); const z = cross(x, y), t = x[0] + y[1] + z[2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return { x: q[0], y: q[1], z: q[2], w: q[3] };
}

export const KINDS = ['cone', 'cube'], HOLDS = KINDS; // what a robot can start with, the normal one first
export const CONES = 54, CUBES = 44; // in a match, both sides together (manual 6.1.1)
export const NET_POSES = ['low', 'mid', 'high', 'stow', 'forks']; // what a driver can ask for. The game adds the piece. forks: only robots that have them
const MOST = 4; // pieces that the sim keeps in one node: a guess
const HAND = 0.7, AGAIN = 1.2, SLIDE = 0.35; // seconds of the human player: until the piece is on the shelf or at the chute, until the next one, and for the way of the shelf or through the chute. Guesses
const OUT = 0.7; // how far the human player pulls a shelf out. All the way, it is so close to the guardrail or the barrier that no robot gets in front of it. A guess
const NEAR = 3.4; // m: so close to the shelves the human player gets ready. A guess
export const REACH = 48; // inches over the frame: manual G107
const LOOSE = 0.25; // seconds that a piece goes through robots after it left one: a guess
const AFTER = 3; // seconds that a piece may still fly after auto, and until the charge station is counted at the end: manual 6.4
const cap = kind => kind === 'cone' ? 'Cone' : 'Cube', HEIGHT = ['low', 'mid', 'high'];
/** What each alliance puts on its four marks. Without a choice: cubes outside, cones inside (manual 6.1.1). */
export const cleanSetup = s => { const one = k => { const l = Array.isArray(s?.[k]) ? s[k] : []; return ['cube', 'cone', 'cone', 'cube'].map((v, i) => KINDS.includes(l[i]) ? l[i] : v); }; return { blue: one('blue'), red: one('red') }; };
/** Does this robot have its piece in the floor intake? */
export const lowered = g => !!g.held && g.below;
/** Speed of auto align, m/s, when there are so many inches to go: as fast as the robot can still brake, and soft at the end. */
const pace = (left, brake = 4, soft = 0.2) => Math.sign(left) * Math.min(Math.abs(left) * soft, Math.sqrt(2 * brake * Math.abs(left) * IN));

const CORNER = 1.5; // m/s: a swerve is not faster than that around a corner, or it slides into the wall. Tuned
/** Speed of a tank on its way: it has to slow down for the next corner too. */
const cruise = (corner, all) => clamp(Math.min(pace(all, 2, 0.12), corner < all - 0.1 ? pace(corner, 1.8, 0.12) + 0.5 : 9), 0.4, 3.4);

// --- ways around the charge stations and the barriers
const BLOCKS = [...STATIONS.map(s => ({ station: s, x0: s.at[0] - s.toe, x1: s.at[0] + s.toe, z0: s.at[2] - s.half[1] - 1, z1: s.at[2] + s.half[1] + 1 })), ...fieldPieces().filter(p => p.kind === 'box' && p.solid && p.name === 'barrier').map(p => ({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1 }))];
const GRID = 271.36; // x of the front of the grids
const BARRIER = BLOCKS.at(-1).z1, gap = (b, [x, z]) => Math.max(b.x0 - x, x - b.x1, b.z0 - z, z - b.z1); // how far a point is outside of a block
/** Does the line from a to b go through this block, if it is so much bigger? */
function cuts(b, more, [ax, az], [bx, bz]) {
  let t0 = 0, t1 = 1; for (const [p, d, lo, hi] of [[ax, bx - ax, b.x0 - more, b.x1 + more], [az, bz - az, b.z0 - more, b.z1 + more]]) { if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; } const u = (lo - p) / d, v = (hi - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } return t1 - t0 > 1e-6;
}
/** The next point on the shortest way from a to b (inches) for a robot that needs so much room, and the length of the way. */
export function route(a, b, room) {
  const on = BLOCKS.find(k => k.station && gap(k, a) < 0); // it stands on a charge station: first down a ramp, not over the side
  if (on && gap(on, b) > 0) { const s = b[0] < on.station.at[0] ? -1 : 1, x = (s < 0 ? on.x0 : on.x1) + s * room, r = route([x, a[1]], b, room); return { next: [x, a[1]], far: Math.abs(x - a[0]) + r.far }; }
  const list = BLOCKS.map(k => ({ k, more: Math.min(room, Math.max(0, gap(k, a) - 0.3), Math.max(0, gap(k, b) - 0.3)) })), free = (p, q) => !list.some(({ k, more }) => cuts(k, more, p, q)); if (free(a, b)) return { next: b, far: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  const pts = [a, b]; for (const { k } of list) for (const x of [k.x0 - room - 0.5, k.x1 + room + 0.5]) for (const z of [k.z0 - room - 0.5, k.z1 + room + 0.5]) if (Math.abs(x) < HALF_L - 14 - room / 2 && Math.abs(z) < HALF_W - room + 1 && !BLOCKS.some(o => o !== k && gap(o, [x, z]) < room - 1)) pts.push([x, z]);
  const far = pts.map(() => Infinity), from = [], done = new Set(); far[0] = 0;
  while (done.size < pts.length) { let i = -1; far.forEach((f, n) => { if (!done.has(n) && f < Infinity && (i < 0 || f < far[i])) i = n; }); if (i < 0 || i === 1) break; done.add(i); pts.forEach((p, n) => { const d = far[i] + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]); if (!done.has(n) && d < far[n] - 1e-9 && free(pts[i], p)) far[n] = d, from[n] = i; }); }
  if (far[1] === Infinity) return { next: b, far: Math.hypot(b[0] - a[0], b[1] - a[1]) }; let i = 1; while (from[i] !== 0) i = from[i]; return { next: pts[i], far: far[1] };
}

/** Everything that all robots of a match share: game pieces, nodes, human players, charge stations, points and the clock. */
export class Field {
  constructor(R, world) {
    this.R = R; this.world = world; this.robots = []; this.setup = cleanSetup(); this.remote = false; this.t = 0;
    this.nodes = NODES.map(n => ({ ...n, pieces: [], early: false })); this.trays = SHELVES.map(s => ({ ...s, at: [s.at[0], s.at[1], s.in + (s.at[2] - s.in) * OUT], piece: null, ask: null, next: 0 })); this.chutes = CHUTES.map(s => ({ ...s, piece: null, ask: null, next: 0 })); this.shelves = SHELVES.map(() => 0); // trays: what is on the sliding shelves. shelves: how far each one is out, 0 to OUT
    this.cones = Array.from({ length: CONES }, (_, i) => makePiece(R, world, 'cone', i)); this.cubes = Array.from({ length: CUBES }, (_, i) => makePiece(R, world, 'cube', i)); this.all = [...this.cones, ...this.cubes]; for (const b of this.all) { b.spin = true; b.pile = null; b.home = null; b.low ??= (b.kind === 'cone' ? 3 : 4) * IN; }
    this.balance = {}; this.stations = {}; for (const s of STATIONS) { this.stations[s.side] = s; this.balance[s.side] = new Balance(R, world, s); }
  }
  // --- field setup
  put(b, where, p, v = ZERO, q = null, w = ZERO) {
    if (b.loose) this.loose(b, 0); b.where = where; b.since = this.t; const on = where === 'field', o = b.body; o.setEnabled(on); if (p) o.setTranslation(xyz(p), on); if (!on) { b.by = null; return; }
    if (q) o.setRotation(q, true); o.setLinvel(xyz(v), true); o.setAngvel(xyz(w), true);
  }
  /** For a moment a piece goes through robots and other pieces: it starts inside of the robot that lets it go. */
  loose(b, s) { b.loose = s ? this.t + s : 0; const o = b.body; for (let i = 0; i < o.numColliders(); i++) o.collider(i).setCollisionGroups(s ? 0x00020001 : 0x00020003); }
  /** Takes a piece away from the robot, the node, the shelf or the chute that has it. */
  leave(b) { if (b.owner?.held === b) b.owner.held = null; b.owner = null; const h = b.home; b.home = null; if (!h) return; if (h.pieces) h.pieces = h.pieces.filter(o => o !== b); else if (h.piece === b) h.piece = null; }
  gone(b) { this.leave(b); this.put(b, 'none', AWAY); }
  newField(match = false) {
    this.t = 0; this.clock = 0; this.running = !match; // the clock of a match starts with the first move of the driver
    this.match = match; this.over = this.final = this.counted = false; this.ended = null; this.score = { blue: 0, red: 0 }; this.charge = { blue: 0, red: 0 }; this.moved = { blue: 0, red: 0 };
    for (const g of this.robots) { g.held = null; g.fresh(); } for (const n of this.nodes) n.pieces = [], n.early = false; for (const s of [...this.trays, ...this.chutes]) Object.assign(s, { piece: null, ask: null, next: 0 }); this.shelves.fill(0); for (const b of this.all) { b.owner = b.home = null; b.shot = undefined; this.put(b, 'none', AWAY); } for (const k in this.balance) this.balance[k].reset();
    this.stocks = { blue: { cone: CONES / 2, cube: CUBES / 2 }, red: { cone: CONES / 2, cube: CUBES / 2 } };
    for (const side of ['blue', 'red']) MARKS.filter(m => m.side === side).forEach((m, i) => { const kind = this.setup[side][i], b = this.free(kind); this.stocks[side][kind]--; this.put(b, 'field', [m.at[0] * IN, half(kind) * IN + 0.001, m.at[2] * IN], ZERO, LEVEL); });
    for (const g of this.robots) g.load(); this.score = this.sum();
  }
  /** A piece that is not in the game. In practice they never run out: then one that lies around far from all robots comes back. */
  free(kind) {
    const list = kind === 'cone' ? this.cones : this.cubes, b = list.find(b => b.where === 'none'); if (b || this.match || this.remote) return b;
    const far = b => { const p = b.body.translation(); return Math.min(9, ...this.robots.map(g => Math.hypot(p.x - g.me.x, p.z - g.me.z))); }; let best = null; for (const b of list) if (b.where === 'field' && (!best || far(b) > far(best))) best = b; if (best && far(best) > 1) { this.gone(best); return best; } return undefined;
  }
  /** Puts a piece in a node, on a shelf or in the chute. */
  store(b, home, where, n = home.pieces?.length) { this.leave(b); const by = b.by; this.put(b, where, AWAY); b.by = by; b.home = home; if (!home.pieces) { home.piece = b; return; } b.order = n; home.pieces.push(b); home.pieces.sort((a, c) => a.order - c.order); }
  /** Where a piece is that lies in a node, on a shelf or in the chute: p (m) and its turn q. */
  spot(b) {
    const h = b.home; if (b.where === 'node') return rest(h, b, h.pieces.indexOf(b)); const yaw = Math.atan2(-h.n[2], h.n[0]) / 2, q = { x: 0, y: Math.sin(yaw), z: 0, w: Math.cos(yaw) };
    if (b.where === 'shelf') return { p: [h.at[0] * IN, (h.at[1] + (h.lie ? FLAT : half(b.kind))) * IN, (h.in + (h.at[2] - h.in) * this.shelves[h.i] / OUT) * IN], q: h.lie ? grip([h.n[0] * Math.cos(SAG), -Math.sin(SAG), h.n[2] * Math.cos(SAG)], [0, -1, 0]) : q }; const k = clamp((this.t - b.since) / SLIDE, 0, 1), out = -8 + 10 * k; // it slides out of the chute
    return { p: [(h.at[0] + h.n[0] * out) * IN, (h.at[1] + half(b.kind) + 1 - 2 * k) * IN, (h.at[2] + h.n[2] * out) * IN], q };
  }

  // --- points
  filled(n) { return n.pieces.some(b => counts(n.kind, b.kind)); }
  /** The grids of one alliance in numbers, see score.js. */
  grid(side) { const own = this.nodes.filter(n => n.side === side); return grids(own.map(n => n.pieces.reduce((s, b) => s + (counts(n.kind, b.kind) ? 1 : 0), 0)), own.map(n => n.early)); }
  /** Points of the grids, of auto and for leaving the community. The end game is in hab. */
  sum() { const one = side => this.grid(side).points + this.charge[side] + this.moved[side] * MOBILITY; return { blue: one('blue'), red: one('red') }; }
  /** All about the points of both sides, for the board: links, co-op, ranking points. */
  board() {
    const g = { blue: this.grid('blue'), red: this.grid('red') }, together = coop(g.blue, g.red), all = s => this.score[s] + this.hab(s), one = (s, o) => { const end = this.robots.reduce((n, r) => n + (r.side === s && r.hab > 2 ? r.hab : 0), 0); return { ...g[s], auto: this.charge[s], moved: this.moved[s], end, ranking: ranking({ links: g[s].links.length, together, charge: this.charge[s] + end, mine: all(s), other: all(o) }) }; };
    return { together, blue: one('blue', 'red'), red: one('red', 'blue') };
  }
  tally(by, extra = '') {
    const was = this.score, now = this.score = this.sum(), g = by ?? null, more = g ? now[g.side] - was[g.side] : 0;
    if (more > 0 && this.t > 0) { g.count++; g.points += more; g.cycle = g.lastScore === null ? null : this.t - g.lastScore; g.lastScore = this.t; g.say(`+${more}${extra}`); }
  }
  get left() { return Math.max(0, MATCH - this.clock); }
  get early() { return this.match && this.clock < AUTO; }
  /** Points of an alliance in the end game: its charge station and parked robots. Live in the last 30 s, and always in practice. */
  hab(side) { return this.robots.reduce((n, g) => n + (g.side === side ? g.hab : 0), 0); }
  /** The charge stations, leaving the community, and the end of auto. Only the server and a match alone decide this. */
  rank() {
    for (const side of ['blue', 'red']) {
      const own = this.robots.filter(g => g.side === side), b = this.balance[side], feel = new Map(); for (const g of own) {
        const p = g.me, pts = under({ x: p.x / IN, z: p.z / IN, heading: g.sim.heading }, g.spec.size), s = this.stations[side], h = Math.abs(p.x / IN - s.at[0]) < 75 && Math.abs(p.z / IN - s.at[2]) < 85 ? b.holds(g.sim) : { on: false, other: true, by: [] }, now = pts.map(([x, z]) => inside('community', side, x, z)); feel.set(g.sim.body.handle, h); g.dock = { on: h.on, docked: false, home: now.every(v => v) };
        if (!now.some(v => v)) { if (this.early && !g.out) { this.moved[side]++; this.score = this.sum(); g.points += MOBILITY; g.say(`+${MOBILITY}, left the community`); } g.out = true; }
      }
      for (const g of own) { // docked (manual 6.4.2): it touches only the station, and partners that the station holds too. So nobody in the whole group that touches each other may touch the carpet
        const all = new Set([g.sim.body.handle]); for (const k of all) for (const o of feel.get(k).by) if (feel.has(o)) all.add(o); const l = [...all].map(k => feel.get(k)); g.dock.docked = g.sim.upright && l.some(h => h.on) && !l.some(h => h.other);
      }
      const s = station(own.map(g => g.dock), b.level); s.each.forEach((n, i) => { const g = own[i]; g.hab = this.match ? this.left <= END ? n : 0 : n > 2 || g.out ? n : 0; }); // in practice, parking counts after the robot was outside once
      if (this.match && !this.counted && this.clock >= AUTO) { const a = station(own.map(g => g.dock), b.level, true); this.charge[side] = a.total; this.score = this.sum(); a.each.forEach((n, i) => { if (n) own[i].points += n, own[i].say(`+${n}, ${a.engaged ? 'engaged' : 'docked'} in auto`); }); }
    }
    if (this.clock >= AUTO) this.counted = true;
  }

  /** One step of everything. */
  step() {
    const all = this.robots, live = all.filter(g => !g.puppet), scales = Object.values(this.balance);
    if (this.match && this.left === 0 && !this.over) { this.over = true; this.ended = this.t; for (const g of all) { g.intake(false); g.say('Match over'); } }
    for (const g of all) g.before(); this.pieces();
    for (const b of scales) b.before(); for (const g of all) g.sim.push(); this.world.step(); for (const b of scales) b.after(); for (const g of all) g.sim.after(); this.t += DT; if (this.running && !this.over) this.clock += DT;
    this.trays.forEach((s, i) => { this.shelves[i] = clamp(this.shelves[i] + (s.piece ? OUT : -OUT) * DT / SLIDE, 0, OUT); });
    for (const g of live) g.grab(); this.people(); for (const g of live) g.warn();
    if (!this.remote && !this.final) { this.rank(); if (this.over && this.t - this.ended > AFTER) this.final = true; } // the last look at the charge station comes 3 s after the end
  }
  /** Free pieces: air, nodes, and the ones that left the field. */
  pieces() {
    for (const b of this.all) {
      if (b.where !== 'field') continue; air(b, DT); if (b.loose && this.t >= b.loose) this.loose(b, 0); const p = b.body.translation(), x = p.x / IN, z = p.z / IN;
      if (Math.abs(x) > HALF_L - 66 && !b.body.isSleeping()) { const n = this.nodes.find(n => n.pieces.length < MOST && Math.abs(x - n.at[0]) < 20 && Math.abs(z - n.at[2]) < 18 && lands(n, b, n.pieces.length)); if (n) { this.land(b, n); continue; } }
      if (b.by && b.shot !== undefined && this.t - b.shot > (Math.abs(x) > GRID ? 4.5 : 2)) { b.by.say('Missed'); b.by = null; b.shot = undefined; }
      if (!this.remote && (p.y < -1 || Math.abs(x) > HALF_L + 6 || Math.abs(z) > HALF_W + 6)) { this.gone(b); this.stocks[x > 0 ? 'blue' : 'red'][b.kind]++; } // the human player at that end takes it. A guess
    }
  }
  land(b, n) {
    const g = b.by, was = this.grid(n.side).links.length, good = counts(n.kind, b.kind); this.store(b, n, 'node'); if (!this.remote && good && this.match && (this.early || this.clock < AUTO + AFTER && b.auto)) n.early = true;
    const more = this.grid(n.side).links.length - was; this.tally(g?.side === n.side ? g : null, more > 0 ? ', link' : ''); b.by = null; b.shot = undefined;
  }
  /** The human players put pieces on the shelves of the double substation, and into the chute. */
  people() {
    if (this.remote) return; const busy = new Set(), { t } = this;
    for (const g of this.robots) {
      if (g.held || this.over) continue; const kind = g.wants, where = g.pose.startsWith('shelf') ? 1 : g.pose.startsWith('chute') ? 2 : g.feeds;
      if (where === 1) { const list = this.trays.filter(s => s.side === g.side && !busy.has(s)), s = list.includes(g.pilot?.goal) ? g.pilot.goal : g.closest(list, NEAR, true)?.goal; if (s) busy.add(s), this.serve(s, kind, 'shelf', kind === 'cone' && g.wantsLying(s)); }
      if (where === 2) {
        const s = this.chutes.find(s => s.side === g.side); if (!s || busy.has(s)) continue; if (g.pose.startsWith('chute')) { if (g.atChute(s)) busy.add(s), this.serve(s, kind, 'chute'); continue; }
        // a robot without a pose for the chute takes the piece from the carpet
        if (g.sucking && g.closest([s], 2.4) && (s.ask || !this.all.some(b => b.where === 'field' && Math.hypot(b.body.translation().x - (s.at[0] + s.n[0] * 24) * IN, b.body.translation().z - (s.at[2] + s.n[2] * 24) * IN) < 0.8))) { busy.add(s); this.serve(s, kind, 'chute'); }
      }
    }
    for (const s of this.trays) if (!busy.has(s)) s.ask = null;
    for (const s of this.chutes) {
      if (!busy.has(s)) s.ask = null; const b = s.piece; if (!b || t - b.since < SLIDE + 0.15) continue; // nobody took it: it falls out
      const at = this.spot(b); this.leave(b); this.put(b, 'field', at.p.map((v, i) => v + s.n[i] * 4 * IN), s.n.map((v, i) => i === 1 ? -0.5 : v * 1.1), at.q); s.next = t + AGAIN;
    }
  }
  /** lie: the cone comes on its side, with the tip to the field. */
  serve(s, kind, where, lie = false) {
    const { t } = this; if (s.piece?.kind === kind && !!s.lie === lie || t < s.next) return; if (s.ask?.kind !== kind || s.ask.lie !== lie) s.ask = { kind, t, lie }; if (t - s.ask.t < HAND) return;
    if (s.piece) { this.stocks[s.side][s.piece.kind]++; this.gone(s.piece); s.ask = { kind, t, lie }; return; } // the wrong one goes back first
    const b = (!this.match || this.stocks[s.side][kind] > 0) && this.free(kind); if (!b) { for (const g of this.robots) if (g.side === s.side && g.wants === kind && !g.held) g.hint(`No ${kind}s left`); return; }
    this.stocks[s.side][kind]--; this.store(b, s, where); s.lie = lie; s.ask = null;
  }

  // --- for a match over the network: where a piece is, as one number
  code(b) { return b.where === 'none' ? 0 : b.where === 'field' ? 1 : b.where === 'held' ? 100 + b.owner.id : b.where === 'node' ? 200 + b.home.i * 10 + b.order : (b.where === 'shelf' ? b.home.lie ? 1050 : 1000 : 1100) + b.home.i; } // 1050: a cone that lies on the shelf
  setCode(b, code) {
    const held = b.where === 'held'; this.leave(b); if (code < 2) { this.put(b, code ? 'field' : 'none', code ? null : AWAY); if (code && held) this.loose(b, LOOSE); return; }
    if (code < 200) { const g = this.robots.find(g => g.id === code - 100); if (g?.held && g.held !== b) this.gone(g.held); this.put(b, 'held', AWAY); b.owner = g ?? { id: code - 100 }; if (g) g.held = b; return; }
    if (code < 1000) { const n = this.nodes[Math.floor((code - 200) / 10)], o = (code - 200) % 10, old = n.pieces.find(x => x.order === o); if (old) this.gone(old); return this.store(b, n, 'node', o); }
    const s = (code < 1100 ? this.trays : this.chutes)[code % 50]; if (s.piece) this.gone(s.piece); this.store(b, s, code < 1100 ? 'shelf' : 'chute'); s.lie = code >= 1050 && code < 1100;
  }
  /** What is not a robot and not a piece, in whole numbers: clock (1/240 s), angle and rate of the charge stations (blue, red), stocks (cones and cubes of blue, then red), nodes filled in auto (one bit each, blue and red), points of the charge station in auto, robots that left the community in auto. */
  extra() { const { balance: b, stocks: s } = this, bits = side => this.nodes.reduce((n, x) => x.side === side && x.early ? n + 2 ** (x.i % 27) : n, 0), n4 = v => Math.round(v * 1e4); return [Math.round(this.clock / DT), n4(b.blue.angle), n4(b.blue.rate), n4(b.red.angle), n4(b.red.rate), s.blue.cone, s.blue.cube, s.red.cone, s.red.cube, bits('blue'), bits('red'), this.charge.blue, this.charge.red, this.moved.blue, this.moved.red]; }
  setExtra(a) {
    const [k, ba, br, ra, rr, bc, bq, rc, rq, be, re, cb, cr, mb, mr] = a; this.stocks = { blue: { cone: bc, cube: bq }, red: { cone: rc, cube: rq } }; this.charge = { blue: cb, red: cr }; this.moved = { blue: mb, red: mr }; for (const n of this.nodes) n.early = Math.floor((n.side === 'blue' ? be : re) / 2 ** (n.i % 27)) % 2 === 1; this.score = this.sum();
    const ago = clamp(Math.round(this.clock / DT) - k, 0, 119); this.balance.blue.set(ba / 1e4, br / 1e4, ago); this.balance.red.set(ra / 1e4, rr / 1e4, ago); // the answer is for a moment that has passed
  }
  /** Takes a robot out of the match. What it holds falls to the ground. */
  remove(g) { this.robots = this.robots.filter(o => o !== g); if (g.held) { const b = g.held, p = g.me; this.leave(b); this.put(b, 'field', [p.x, p.y + 0.5, p.z], ZERO, LEVEL); } g.held = null; this.world.removeRigidBody(g.sim.body); }

  /** Would a piece with this place, speed and turn score in one of these nodes? It flies in numbers only. A pole has the same rule as for the real piece. A shelf or a spot on the carpet must be hit well inside: the real ones forgive more, so Ready keeps its word. */
  falls(kind, { p, v, q, w }, nodes) {
    p = [...p]; v = [...v]; const h = 1 / 120, ghost = { kind, where: 'field', ghost: true, body: { translation: () => xyz(p), linvel: () => xyz(v), angvel: () => xyz(w), rotation: () => q, isSleeping: () => false } }, high = half(kind), left = new Set(nodes), inv = { x: -q.x, y: -q.y, z: -q.z, w: q.w };
    for (let i = 0; i < 150 && p[1] > 0.05 && left.size; i++) {
      for (const n of left) {
        const c = n.pieces.length; if (n.kind === 'cone') { if (lands(n, ghost, c)) return n; const d = rot(inv, [n.at[0] - p[0] / IN, n.at[1] + (c ? CONE.tall - CONE.sit + (c - 1) * CONE.nest : 0) - p[1] / IN, n.at[2] - p[2] / IN]), deep = d[1] + high; if (deep > -0.3 && deep < CONE.tall && Math.hypot(d[0], d[2]) < 4.5) left.delete(n); continue; } // the rim or the side hits the pole
        const out = (p[0] / IN - n.at[0]) * n.n[0], side = Math.abs(p[2] / IN - n.at[2]), y = p[1] / IN - n.at[1] - c * CUBE.size, [deep, wide] = n.half;
        if (n.kind === 'cube' && y < high + 2.6 && out > deep - 4 && out < deep + 5) left.delete(n); // hits the low wall in front of the shelf
        else if (v[1] < 0 && y < high + 3) { left.delete(n); if (out > 1 - deep && out < deep - (n.kind === 'hybrid' && kind === 'cube' ? 2.9 : 2.5) && side < wide - 3.5) return n; }
      }
      fly(kind, p, v, h);
    } return null;
  }
}
/** Has this pose a way for a piece in the floor intake (low), or for one in the scoring tool? */
const has = (p, low) => !!p && p.ways.some(w => (w.tool === 'floor') === low);
const SAG = Math.asin((CONE.base / 2 - CONE.r1) / CONE.tall), FLAT = (CONE.base / 2 + CONE.r1) / 2 * Math.cos(SAG); // a cone that lies: its tip is a little down, and its middle is so many inches over the ground
const half = kind => kind === 'cone' ? CONE.tall / 2 : CUBE.size / 2; // inches from the carpet to the middle

/** One robot in a match: arm, what it holds, and what its driver asks for. Alone it makes its own field. puppet: another player drives it, and the server says how. */
export class Game {
  constructor(sim, side = 'blue', shared = null, id = 0) {
    this.sim = sim; this.side = side; this.R = sim.R; this.id = id; this.puppet = false; this.f = shared ?? new Field(sim.R, sim.world); this.pose = 'stow'; this.autoAim = true; this.align = null; this.pilot = null; this.hab = 0; this.up = 0; this.cube = false; this.feed = 0; this.start = { setup: cleanSetup(), hold: 'cone' };
    this.use(); this.fresh(); this.f.robots.push(this); if (!shared) this.newField();
  }
  /** Takes the arm and the poses of the robot that the drive simulation has now. */
  use() { const s = this.spec = this.sim.robot; this.poses = s.poses; this.rig = s.rig; this.turned = 0; this.pose = 'stow'; this.j = {}; for (const k in s.joints) this.j[k] = { at: 0, v: 0, to: 0 }; const can = KINDS.filter(k => s.rig.tools[k]); this.only = s.only ?? (can.length === 1 ? can[0] : null); if (this.only) this.cube = this.only === 'cube'; this.now = null; this.tines = []; if (s.rig.forks) this.fork(s.rig.forks); }
  /** Forks that a partner can drive on: bodies of their own shape, fixed to the robot. They are there only while the forks are down. The wheels of other robots feel them, and so do the carpet and the charge station, bumpers do not.
   *  They do not give a third place on the station. The tines of 11 are 9.5 in over its own carpet, so they reach over the deck (9.1 in) while 11 stands beside it. To count, 11 would have to hang on them:
   *  its 136 lb are 17 in outside of the edge of the deck = 2300 in lb. A partner has only its outer wheels on the tines, 68 lb at 6 in inside of the edge = 400 in lb. Even all of its weight on longer tines is under 2200. So nothing lifts 11 here. */
  fork({ blocks, joint }) {
    const v = values(this.rig, this.poses.forks.ways[0].to); this.forkAt = v[joint]; for (const b of blocks) { const d = this.R.ColliderDesc.convexHull(new Float32Array(b.p.flatMap(p => carry(this.rig, b.body, v, p, [1, 0, 0]).p.map(c => c * IN)))); if (!d) continue; const c = this.sim.world.createCollider(d.setDensity(0).setFriction(0.1).setRestitution(0).setCollisionGroups(0x00010001), this.sim.body); c.setEnabled(false); this.tines.push(c); this.sim.shell.push(c); }
  }
  get me() { return this.sim.body.translation(); }
  get stock() { return this.f.stocks[this.side]; } get left() { return this.f.left; }
  /** The piece that the driver wants next. */
  get wants() { return this.only ?? (this.cube ? 'cube' : 'cone'); }
  /** What the robot has in its hands, or wants to have. */
  get kind() { return this.held?.kind ?? this.wants; }
  /** Where the intake takes the wanted piece: 0 floor, 1 shelf, 2 chute. If the robot cannot do what the driver picked, the next best. */
  get feeds() { const k = cap(this.wants), p = this.poses, can = [p['floor' + k] || p['tip' + k], p['shelf' + k], p['chute' + k] || p['floor' + k]]; return [this.feed, 1, 2, 0].find(i => can[i]) ?? 0; }
  put(...a) { this.f.put(...a); } free(kind) { return this.f.free(kind); } tally() { this.f.tally(this); } step() { this.f.step(); }
  newField(match = false) { this.f.setup = cleanSetup(this.start.setup); this.f.newField(match); }
  /** Forgets the last match. */
  fresh() { this.count = 0; this.points = 0; this.cycle = null; this.lastScore = null; this.held = null; this.gone = null; this.back = null; this.busy = 0; this.below = false; this.turns = null; this.next = this.plan = null; this.late = false; this.event = this.caught = null; this.align = this.pilot = null; this.sucking = false; this.setUp(0); this.dir = 0; this.want = this.spent = this.out = false; this.way = null; this.hab = this.warned = 0; this.sure = null; this.dock = { on: false, docked: false, home: false }; }
  /** Starts with one game piece and the arm down. */
  load() { const kind = this.only ?? (KINDS.includes(this.start.hold) ? this.start.hold : 'cone'), b = this.free(kind); if (b) { this.f.stocks[this.side][kind]--; this.take(b); } this.setPose('stow'); for (const k in this.j) Object.assign(this.j[k], { at: this.j[k].to, v: 0 }); this.event = this.caught = null; }
  take(b) { this.f.leave(b); this.put(b, 'held', AWAY); b.owner = this; b.shot = undefined; this.held = b; this.below = false; this.turns = null; this.caught = { t: this.t }; }
  /** After a piece came in: a floor intake hands it over, then the arm goes home. It stays in the intake if the driver already chose a row that the intake itself reaches, or if the robot can score this piece only from there. */
  got(b, low = false, stay = 0.1) {
    const k = cap(b.kind), rows = HEIGHT.map(h => this.poses[h + k]).filter(Boolean); this.take(b); this.below = low; this.busy = this.t; this.next = this.plan; this.plan = null;
    if (low && !(this.next && has(this.poses[this.next + k], true)) && !(rows.length && !rows.some(p => has(p, false)))) this.swap(false); this.back = Math.max(this.busy, this.t + stay);
  }
  /** The piece goes from the floor intake to the scoring tool, or back (low). Gives false if the robot has no way to do that. */
  swap(low) { if (!this.poses['feed' + cap(this.held.kind)]) return false; this.turns = low; this.busy = this.t + (this.rig.feed ?? 0); return true; }
  /** For the network: which way of the pose, and 4 more if the piece is in the floor intake. */
  get flip() { return this.turned | (this.held && this.below ? 4 : 0); }
  set flip(v) { this.turned = v & 3; const low = !!(v & 4); if (this.held && low !== this.below) { this.below = low; if (!this.puppet) this.busy = this.t, this.turns = null; } }
  /** The server says that this robot has a piece which this browser missed. */
  received() { const b = this.held; if (b) this.got(b, this.pose.startsWith('floor') && !!this.rig.tools.floor?.pieces?.includes(b.kind)); }

  // --- poses. A driver asks for low, mid, high or stow. The robot itself also takes the others
  setPose(name) {
    const all = this.poses, k = HEIGHT.includes(name) ? cap(this.kind) : ''; if (!all[name + k]) { if (!k) return; const can = HEIGHT.some(h => all[h + k]); return this.say(can ? 'This robot does not reach that' : `This robot does not score ${this.kind}s`); }
    if (this.t < this.busy) { this.next = name; return; } // the game piece is still on its way through the robot
    if (this.held && (k || name === 'stow')) { // is the piece in the tool that this pose needs?
      const low = this.below, p = k ? all[name + k] : all['carry' + cap(this.held.kind)]; if (k ? !has(p, low) : low && !(p && has(p, true))) { if (this.swap(!low)) { this.next = name; this.back = null; return this.goals(); } if (k) return this.say('This robot does not reach that'); }
    }
    this.pose = name + k; this.back = null; if (this.spec.turret && !all[this.pose].aim) this.j[this.rig.turret].to = 0; this.goals();
  }
  /** The ways of a pose that count now, with their numbers: a piece in the floor intake (tool: 'floor') has its own ones. */
  ways(p) { const all = p.ways.map((w, i) => ({ w, i })), low = !!this.held && this.below, own = all.filter(({ w }) => (w.tool === 'floor') === low); return own.length ? own : all; }
  /** The way that the robot takes now. */
  get using() { const l = this.ways(this.poses[this.pose]); return (l.find(o => o.i === this.turned) ?? l[0]).w; }
  goals() { // one of the ways of the pose. The robot hands a piece over, or carries it, in a pose of its own
    const all = this.poses, c = this.held && cap(this.held.kind), own = !c ? null : this.t < this.busy ? all['feed' + c] : this.pose === 'stow' || this.pilot?.down ? all['carry' + c] : null, p = own ?? all[this.pilot?.down ? 'stow' : this.pose], l = this.ways(p), to = (p === all[this.pose] ? this.using : (l[this.turned] ?? l[0]).w).to; for (const k in this.j) if (k !== this.rig.turret) this.j[k].to = to[k] ?? 0;
  }
  /** Row and piece of a scoring pose, or 'shelf' or 'chute'. */
  get aim() { return this.poses[this.pose].aim ?? null; }
  get arriving() { return Object.keys(this.j).some(k => Math.abs(this.j[k].to - this.j[k].at) > (this.rig.slides.includes(k) ? 1 : 3)); }

  // --- where things are
  /** Points of the arm in robot axes (m), and directions. cone, cube, low (floor intake): null if the robot has no such tool. */
  reach() {
    const at = {}; for (const k in this.j) at[k] = this.j[k].at; const one = n => { const t = tool(this.rig, n, at); return t && { at: t.p.map(v => v * IN), dir: t.d, up: t.up ?? [0, 1, 0] }; }, r = { cone: one('cone'), cube: one('cube'), low: one('floor') }; r.main = (this.held && this.below ? r.low : r[this.kind]) ?? r.cone ?? r.cube ?? r.low; r.hold = r.main.at; r.dir = r.main.dir; return r;
  }
  world(p) { const o = arr(this.me); return rot(this.sim.body.rotation(), p).map((v, i) => v + o[i]); }
  /** Speed of a point of the robot. */
  moving(p) { const b = this.sim.body, c = arr(b.worldCom()), l = arr(b.linvel()), w = arr(b.angvel()), r = p.map((v, i) => v - c[i]), x = cross(w, r); return l.map((v, i) => v + x[i]); }
  /** Place, speed and turn of the piece if it leaves now. still: as if the robot stood still. */
  launch(still = false) { const r = (this.now ?? this.reach()).main, q = this.sim.body.rotation(), p = this.world(r.at), d = rot(q, r.dir), out = this.using.out ?? this.poses[this.pose].out ?? 0, m = still ? ZERO : this.moving(p); return { p, v: d.map((c, i) => c * out + m[i]), q: mul(q, grip(r.up, r.dir)), w: still ? ZERO : arr(this.sim.body.angvel()) }; }
  /** The open goals of a pose. */
  open(pose = this.pose) {
    const a = this.poses[pose]?.aim, { f } = this; if (!a) return []; if (a === 'shelf') return f.trays.filter(s => s.side === this.side); if (a === 'chute') return f.chutes.filter(s => s.side === this.side);
    const row = f.nodes.filter(n => n.side === this.side && n.row === a.row && counts(n.kind, a.piece)), free = row.filter(n => !n.pieces.length); return free.length || !f.nodes.every(n => n.side !== this.side || f.filled(n)) ? free : row.filter(n => n.pieces.length === 1); // all nodes are full: now a second piece counts
  }
  /** The closest goal of a list that the robot stands in front of. any: also far to the side. */
  closest(list, near = 3, any = false) {
    const me = arr(this.me); let best = null; for (const g of list) { const d = [g.at[0] * IN - me[0], 0, g.at[2] * IN - me[2]], far = Math.hypot(d[0], d[2]); if (far < near && -dot(d, g.n) > (any ? 0 : 0.15)) near = far, best = { goal: g, d, far }; } return best;
  }
  /** Should the human player lay the cone on its side? The way of the pose for the shelf says so: the one that the robot takes now, or the one for the side that looks to the shelf. */
  wantsLying(s) {
    const p = this.poses.shelfCone; if (!p?.ways.some(w => w.lying)) return false; if (this.pose === 'shelfCone') return !!this.using.lying;
    const look = Math.atan2(s.n[2], -s.n[0]), e = w => Math.abs(wrap(look - (w.face ?? 0) * D - this.sim.heading)); return !!p.ways.reduce((x, y) => e(y) < e(x) ? y : x).lying;
  }
  target() { return this.aim ? this.closest(this.open(), 2.6) : null; }

  // --- auto align: while the driver holds the button, the robot drives itself in front of a goal and stops when it can score
  /** side: 'left' or 'right' as the driver sees it. null: off. */
  setAlign(side) {
    if (this.climbs) side = null; if (side === this.align) return; this.align = side; this.pilot = null; this.late = false; if (!side || this.over) return;
    if (!this.aim && !HEIGHT.includes(this.next)) { // no height chosen yet: the highest place that is open. An empty robot goes for a new piece
      const k = cap(this.kind), to = this.held ? ['high', 'mid', 'low'].filter(h => this.poses[h + k] && this.open(h + k).length) : (this.feeds === 2 ? ['chute', 'shelf'] : ['shelf', 'chute']).map(w => w + k).filter(w => this.poses[w]); if (to.length) this.setPose(to[0]);
    }
    if (!this.aim && HEIGHT.includes(this.next)) { this.late = true; return; } // first the piece has to get into the right tool
    const goal = this.lock(); if (!goal) return this.say(this.open().length ? 'Too far away: drive closer first' : 'No free place for this'); this.pilot = { goal, near: false, had: this.held, tries: 0 };
  }
  /** The goal for auto align: the left or right cone pole in the closest grid that has it free, or the left or right shelf. Cubes have one place in each grid, and low goes to the closest free spot. */
  lock() {
    const list = this.open(), me = arr(this.me), far = g => Math.hypot(g.at[0] * IN - me[0], g.at[2] * IN - me[2]); if (!list.length || Math.min(...list.map(far)) > 7) return null; // m: a guess
    const a = this.aim, k = (this.side === 'blue' ? 1 : -1) * (this.align === 'left' ? -1 : 1), close = l => l.reduce((x, y) => far(y) < far(x) ? y : x); // the drivers look along +x (blue) or -x (red): their right hand is +z or -z
    if (a === 'shelf') return list.reduce((x, y) => (y.at[2] - x.at[2]) * k > 0 ? y : x); if (a === 'chute' || a.row === 0 || a.piece === 'cube') return close(list);
    const mid = NODES.filter(n => n.side === this.side && n.row === 2 && n.kind === 'cube').map(n => n.at[2]), from = i => Math.abs(mid[i] * IN - me[2]); for (const i of [0, 1, 2].sort((x, y) => from(x) - from(y))) { const n = list.find(n => n.grid === i && (n.at[2] - mid[i]) * k > 0); if (n) return n; } return close(list);
  }
  /** One step of auto align. way: the chosen way of the pose, h: heading that points the tool at the goal. The robot goes to the spot where the tool is right, and the last bit straight at the goal. */
  steer(way, h) {
    const { sim, pilot: a } = this, { cmd } = sim, { goal } = a, n = [goal.n[0], goal.n[2]], look = Math.atan2(n[1], -n[0]), right = [Math.sin(look), Math.cos(look)], p = this.me, me = [p.x / IN, p.z / IN], stand = way.stand + (a.more ?? 0), side = way.side ?? 0;
    const at = [0, 1].map(i => goal.at[i * 2] + n[i] * stand - right[i] * side), room = sim.size.w / 2 + ROBOT.bumper + 5; if (goal.row === 0) at[1] = clamp(at[1], BARRIER + room, HALF_W - room); // the outer spots on the carpet are wide: not so close to the wall
    const d = [at[0] - me[0], at[1] - me[1]], e = wrap(h - sim.heading), ramp = goal.row === undefined ? null : BLOCKS.find(b => b.station && Math.abs(at[1] - b.station.at[2]) < b.station.half[1] + sim.size.w / 2 + 5 && b.station.side === this.side), clear = Math.min(way.clear ?? (this.aim === 'shelf' ? 17 : 14), ramp ? Math.max(3, gap(ramp, at) - sim.size.l / 2 - ROBOT.bumper) : 99), top = sim.top * cmd.limit, size = Math.min(sim.size.l, sim.size.w) / 2 + ROBOT.bumper + 1.5; cmd.turn = cmd.x = cmd.z = 0; cmd.robot = cmd.slow = false; cmd.face = h;
    const out = -(d[0] * n[0] + d[1] * n[1]), lat = d[0] * right[0] + d[1] * right[1]; // inches that are left: towards the goal (+: still too far away), and to the right
    // too close to move the arm (way.clear: so many inches before the spot it touches nothing): first back with the arm down. Not if the arm is there already
    a.up = a.up || out > clear - 1.5 || a.up === undefined && !this.arriving; a.down = !a.up; const calm = a.up && !this.arriving && this.t >= this.busy;
    const fine = Math.abs(out) < 0.6 && Math.abs(lat) < 0.6 && Math.abs(e) < 0.04; a.done = !!this.held && calm && a.near && sim.speed < (way.shot ? 0.12 : 0.4) && Math.abs(out) < 2.5 && this.ready; a.wait = a.near && calm && !a.done && !!this.held && (fine || sim.speed < 0.04) ? (a.wait ?? 0) + DT : 0;
    if (a.wait > 0.5) { a.wait = 0; if (Math.abs(lat) > 1 || Math.abs(e) > 0.08 || Math.abs(out) > 3) { a.near = false; a.tries++; } else a.more = [-1.5, 1.5, -3, 3, 0][a.i = ((a.i ?? -1) + 1) % 5]; } // not right there: try a little closer, a little further, or start again
    if (a.done && fine) return; if (sim.tank) return this.tank(at, d, h, calm ? 0 : clear, top, size, n);
    if (!a.near) { // first to a point in front of the goal, around what is in the way
      const wall = HALF_W - (Math.abs(e) > 0.45 && n[0] ? Math.hypot(sim.size.l / 2, sim.size.w / 2) + ROBOT.bumper + 1 : 0), lead = [at[0] + n[0] * (clear - 1), clamp(at[1] + n[1] * (clear - 1), -wall, wall)], r = route(me, lead, size), to = [r.next[0] - me[0], r.next[1] - me[1]], far = Math.hypot(...to) || 1, last = r.next === lead;
      if (last && Math.abs(lat) < 2 + Math.max(0, out) * 0.16 && out > -2 && out < 70 && Math.abs(e) < 0.45) a.near = true; else return this.fly(to, (last ? Math.abs(pace(far + 5)) : Math.min(Math.abs(pace(r.far)), Math.abs(pace(far, 4)) + CORNER)) * (last && far < 1.5 ? 0 : 1));
    }
    if (Math.abs(lat) > 5 + Math.max(0, out) * 0.2) a.near = false; // pushed away
    const v = a.down ? pace(out - clear - 1) : !calm && out < clear ? 0 : pace(out, 3.5, 0.17) * clamp(1.4 - Math.abs(e) / 0.3, 0.2, 1), s = clamp(pace(lat), -3, 3); this.fly([-n[0] * v + right[0] * s, -n[1] * v + right[1] * s], Math.hypot(v, s)); // the arm must be up before the last bit
  }
  /** A swerve moves in this direction, m/s. */
  fly(to, v) { const { cmd } = this.sim, far = Math.hypot(...to) || 1, s = Math.min(1, Math.min(4, v) / (this.sim.top * cmd.limit)); cmd.x = to[0] / far * s; cmd.z = to[1] / far * s; }
  /** A tank turns to a point and drives there, forwards or backwards. It brakes before it turns: turning wheels have no grip left to stop. */
  roll(to, v) { const { sim } = this, { cmd } = sim; let w = Math.atan2(-to[1], to[0]), k = 1; if (Math.abs(wrap(w - sim.heading)) > Math.PI / 2) w += Math.PI, k = -1; if (Math.abs(wrap(w - sim.heading)) > 0.6 && sim.speed > 0.5) { cmd.face = null; return; } cmd.face = w; cmd.x = k * clamp(1.25 - Math.abs(wrap(w - sim.heading)) / 0.8, 0, 1) * Math.min(1, v / (sim.top * cmd.limit)); }
  /** Auto align for a tank: it goes to the start of a line that ends at the spot, turns, and drives along the line. Also for robots that score to their side: then the line goes along the wall. */
  tank(at, d, h, wait, top, size, n) { // wait: so far away it waits for the arm, inches
    const { sim, pilot: a } = this, { cmd } = sim, { goal } = a, u = [Math.cos(h), -Math.sin(h)], r = [Math.sin(h), Math.cos(h)], ahead = d[0] * u[0] + d[1] * u[1], off = d[0] * r[0] + d[1] * r[1], face = u[0] * n[0] + u[1] * n[1], e = wrap(h - sim.heading), p = this.me, me = [p.x / IN, p.z / IN]; cmd.z = 0;
    if (a.kick > 0) { a.kick -= DT; cmd.face = null; cmd.x = a.back * 0.35; return; } const stuck = on => { a.idle = on && sim.speed < 0.04 && Math.abs(sim.body.angvel().y) < 0.08 ? (a.idle ?? 0) + DT : 0; if (a.idle > 0.5) a.idle = 0, a.kick = 0.4, a.back = -(a.back ?? -1); }; // it cannot turn here: roll a little first
    const turns = Math.hypot(sim.size.l / 2, sim.size.w / 2) + ROBOT.bumper + 1, low = this.side === 'blue' === goal.at[0] < 0 ? BARRIER : -HALF_W, tight = b => b.station && Math.abs(at[1] - b.station.at[2]) < b.station.half[1] + turns + 1;
    const from = s => { let run = (BLOCKS.some(tight) ? 24 : 38) + 6 * Math.min(3, a.tries), q; do { q = [at[0] - s * u[0] * run, at[1] - s * u[1] * run]; run -= 2; } while (run > -24 && BLOCKS.some(b => tight(b) && gap(b, q) < turns) && (run > 8 || Math.abs(q[0]) < GRID - turns - 1)); if (Math.abs(face) > 0.5) q[1] = clamp(q[1], low + turns, HALF_W - turns); return q; }; // room to turn: between the grid and the charge station, and beside the wall. run less than 0: it turns closer to the grid, and then goes out to its spot
    a.s ??= Math.abs(face) > 0.5 ? -Math.sign(face) : [1, -1].map(s => ({ s, p: from(s) })).sort((x, y) => (Math.abs(x.p[1]) > HALF_W - 20) - (Math.abs(y.p[1]) > HALF_W - 20) || Math.hypot(x.p[0] - me[0], x.p[1] - me[1]) - Math.hypot(y.p[0] - me[0], y.p[1] - me[1]))[0].s; const { s } = a, left = ahead * s;
    if (!a.near) {
      if (Math.abs(off) < Math.max(0.8, (left - 10) * 0.16) && Math.abs(e) < 0.3 && left > 7 && left < 90) a.near = true, a.turn = false;
      else {
        const spot = from(s), way = route(me, spot, size + 3), to = [way.next[0] - me[0], way.next[1] - me[1]], far = Math.hypot(...to), last = way.next === spot; if (far > 8) a.turn = a.stood = false;
        if (a.turn ||= last && far < 1.6) { if (sim.speed > 0.3 && !a.stood) { cmd.face = null; return; } a.stood = true; stuck(Math.abs(e) > 0.1); if (Math.abs(e) < 0.06) a.turn = false, a.near = true; return; }
        this.roll(to, cruise(far, way.far)); return stuck(true);
      }
    }
    if (left < 6 && Math.abs(off) > (goal.row === 0 ? 5 : 2.2) || Math.abs(off) > 12) { a.near = false; a.tries++; return; }
    cmd.face = Math.abs(left) > 3 ? h - Math.sign(left) * s * Math.atan(clamp(off, -14, 14) / 15) * Math.min(1, Math.abs(left) / 9) : h; if (a.down) { cmd.face = h; cmd.x = -s * 0.8 / top; return; } if (Math.abs(left) < 0.5 || wait && left < wait) return; cmd.x = s * Math.sign(left) * clamp(Math.abs(pace(left, 1.8, 0.09)), 0.14, 2.4) / top * clamp(1.3 - Math.abs(wrap(cmd.face - sim.heading)) / 0.4, 0, 1);
  }
  /** Would the piece score if it left now? */
  get ready() { const s = this.sure; if (s && s.t === this.t && s.pose === this.pose && s.held === this.held) return s.yes; const yes = this.fires(false); this.sure = { t: this.t, pose: this.pose, held: this.held, yes }; return yes; }
  fires(still) {
    const b = this.held, a = this.aim; if (!b || !a?.piece || a.piece !== b.kind || this.t < this.busy || this.arriving) return false;
    const l = this.launch(still), near = this.open().filter(n => Math.hypot(n.at[0] * IN - l.p[0], n.at[2] * IN - l.p[2]) < 3); return near.length > 0 && !!this.f.falls(b.kind, l, near);
  }
  /** Part of the match, and the time that is left of it. */
  get phase() { return this.match && this.clock < AUTO ? { name: 'Auto', left: AUTO - this.clock } : { name: this.left > END ? 'Teleop' : 'End game', left: this.left }; }
  go() { this.running = true; }

  // --- driver
  /** Intake on or off. The wanted piece and the place come from setMode. */
  intake(on) {
    if (this.climbs) on = false; if (on === this.sucking) return; this.sucking = on; const k = cap(this.wants); this.plan = on && !this.held ? HEIGHT.find(h => this.pose === h + k && has(this.poses[h + k], true)) ?? null : null; // a low row that is already chosen: the piece can stay in the intake
    if (on && !this.held) { const p = [this.poses['floor' + k] ? 'floor' : 'tip', 'shelf', this.poses['chute' + k] ? 'chute' : 'floor'][this.feeds] + k; if (this.poses[p]) this.setPose(p); else this.say(`This robot does not take ${this.wants}s`); }
    else if (!on && !this.held && !this.pilot && /^(floor|tip|shelf|chute)/.test(this.pose)) this.setPose('stow');
  }
  /** Both choices stay until the driver changes them. cube: the piece that the driver wants, true = cube. feed: 0 floor, 1 shelf of the double substation, 2 chute of the single substation. */
  setMode(cube, feed = 0) {
    cube = this.only ? this.only === 'cube' : !!cube; feed = clamp(Math.round(+feed) || 0, 0, 2); if (cube === this.cube && feed === this.feed) return; this.cube = cube; this.feed = feed; if (this.held) return;
    if (this.sucking) this.sucking = false; // the held button starts again in the new place
    else if (/^(shelf|chute)/.test(this.pose)) { const p = this.pose.slice(0, 5) + cap(this.wants); this.setPose(this.poses[p] ? p : 'stow'); }
  }
  /** What a height button does: the same one again puts the arm down. */
  toggle(name) { return this.pose === name + (HEIGHT.includes(name) ? cap(this.kind) : '') || this.plan === name ? 'stow' : name; }
  choose(name) {
    if (!NET_POSES.includes(name) || this.climbs && !(name === 'forks' || name === 'stow' && this.pose === 'forks')) return; const p = HEIGHT.includes(name) && this.poses[name + cap(this.kind)];
    if (this.sucking && !this.held && /^(floor|tip)/.test(this.pose)) { if (p && has(p, true)) { this.plan = name; return; } if (name === 'stow' && this.plan) { this.plan = null; return; } } // while the intake runs: for the piece that comes
    this.setPose(name);
  }
  shoot() {
    if (this.over || this.climbs) return; const b = this.held; if (!b) return this.say('Nothing to score'); if (!this.aim?.piece) return this.say('Pick a height first'); if (this.t < this.busy) return;
    const l = this.launch(); this.f.leave(b); this.put(b, 'field', l.p, l.v, l.q, l.w); this.f.loose(b, LOOSE); b.by = this; b.shot = this.t; b.auto = this.f.early; this.held = null; this.gone = this.t; this.back = this.t + 0.4;
  }
  say(text) { this.event = { text, t: this.t }; }
  /** A message that can come again and again: not more than every 3 s. */
  hint(text) { if (this.t < this.warned) return; this.warned = this.t + 3; this.say(text); }
  /** The robot reaches too far over its frame (G107). Only a message, no points. */
  warn() { const r = this.now, { l, w } = this.spec.size; if (r && Math.max(Math.abs(r.hold[0]) / IN - l / 2, Math.abs(r.hold[2]) / IN - w / 2) > REACH) this.hint(`Foul in a real match: over ${REACH} in outside the frame`); }

  /** Aim, auto align and arm, before the world moves. */
  before() {
    const { sim } = this; if (this.puppet) return this.move(); if (this.over) sim.drive({ x: 0, z: 0, turn: 0 }); sim.cmd.face = sim.cmd.nudge = null;
    if (this.turns !== null && this.t >= this.busy) { this.below = this.turns; this.turns = null; }
    if (this.next && this.t >= this.busy) { const n = this.next; this.next = null; this.setPose(n); if (this.late && !this.next) { const side = this.align; this.align = null; this.setAlign(side); } } else if (this.back && this.t >= Math.max(this.back, this.busy)) this.setPose('stow');
    if (this.climbs && !this.over) return this.line(); if (this.sucking && !this.held) this.look();
    if (this.pilot && (this.held !== this.pilot.had || this.over || !this.aim)) this.pilot = null; // scored or picked up: press again for the next one
    if (this.pilot && !this.open().includes(this.pilot.goal)) { const goal = this.lock(); this.pilot = goal && { goal, near: false, had: this.held, tries: 0 }; } // another height, or somebody else was faster
    const me = this.me, { spec } = this, p = this.poses[this.pose], g = this.pilot?.goal, aim = this.seen = g ? { goal: g, d: [g.at[0] * IN - me.x, 0, g.at[2] * IN - me.z] } : this.target(), tu = spec.turret && this.j[this.rig.turret]; this.aimed = aim?.goal ?? null;
    if (tu && p.aim) { // the turret follows the goal, the short way round if its range allows it
      if (aim && (this.autoAim || g)) { const w = -Math.atan2(aim.d[2], aim.d[0]) - sim.heading, a = [-2, -1, 0, 1, 2].map(n => w / D + n * 360).filter(v => v >= spec.turret[0] && v <= spec.turret[1]); if (!a.length) a.push(spec.turret[Math.cos(w - spec.turret[0] * D) > Math.cos(w - spec.turret[1] * D) ? 0 : 1]); tu.to = a.reduce((x, y) => Math.abs(y - tu.at) < Math.abs(x - tu.at) ? y : x); } else tu.to = 0;
    }
    if (aim && (!tu || g)) { // the side of the robot that is closer to the goal
      const n = aim.goal.n, look = Math.atan2(n[2], -n[0]), to = sim.tank && !g ? Math.atan2(-aim.d[2], aim.d[0]) : look, need = this.ways(p).map(({ w, i }) => { const h = to - (w.face ?? 0) * D; return { i, h, e: Math.abs(wrap(h - sim.heading)) }; }); let best = need.reduce((x, y) => y.e < x.e ? y : x);
      const now = need.find(n => n.i === this.turned) ?? need[0]; if (now.e < best.e + 0.35) best = now; if (g) { best = need.find(n => n.i === this.pilot.side) ?? best; this.pilot.side = best.i; } this.turned = best.i; const w = p.ways[best.i];
      if (g) this.steer(w, best.h);
      else if (this.autoAim) { sim.cmd.face = best.h; if (!sim.tank) { const r = [Math.sin(look), Math.cos(look)], off = aim.d[0] * r[0] + aim.d[2] * r[1] - (w.side ?? 0) * IN, v = clamp(off * 6, -1.5, 1.5); sim.cmd.nudge = [r[0] * v, r[1] * v]; } } // the whole robot turns to the goal without the button. A swerve also moves in front of it
    }
    this.goals(); const up = spec.slowUp, lift = up && this.j[up[3] ?? Object.keys(this.j)[0]]; sim.cmd.limit = up ? 1 - (1 - up[2]) * clamp((lift.at - up[0]) / (up[1] - up[0]), 0, 1) : 1; this.move();
  }
  /** A cone that lies needs another pose than one that stands: the arm gets ready for the closest one. */
  look() {
    if (!/^(floor|tip)Cone$/.test(this.pose) || !this.poses.tipCone || !this.poses.floorCone) return; const r = this.now ?? this.reach(), at = this.world((r.low ?? r.main).at); let near = 1.5, best = null;
    for (const b of this.f.cones) { if (b.where !== 'field') continue; const p = b.body.translation(), far = Math.hypot(p.x - at[0], p.z - at[2]); if (far < near) near = far, best = b; } if (!best) return; const to = lying(best) === 'up' ? 'floorCone' : 'tipCone'; if (to !== this.pose) { this.pose = to; this.goals(); }
  }

  // --- the charge station. Nothing is on rails: while the driver holds the button, the robot lines up, drives up the ramp and keeps the balance by the tilt, as real robots do with a gyro
  /** The robot balances by itself. */
  get climbs() { return !!this.want && !this.spent; }
  /** The driver holds the button. Let go: the robot stops, and the driver has it back. */
  setClimb(on) {
    if (!on) { this.want = this.spent = false; this.way = null; return; } if (this.want || this.over) return; this.want = true; const s = this.f.stations[this.side], p = this.me;
    if (Math.hypot(p.x / IN - s.at[0], p.z / IN - s.at[2]) > 200) { this.spent = true; return this.say('Drive to your charge station first'); } if (this.pose !== 'forks') this.setPose('stow'); this.way = { phase: 'go' };
  }
  setUp() { this.up = 0; }
  line() {
    const { sim, way: c } = this, { cmd } = sim, s = this.f.stations[this.side], b = this.f.balance[this.side], p = this.me, me = [p.x / IN, p.z / IN], long = sim.size.l / 2 + ROBOT.bumper, wide = sim.size.w / 2 + ROBOT.bumper, dx = me[0] - s.at[0], dz = me[1] - s.at[2]; this.pilot = null; this.seen = this.aimed = null; cmd.limit = 1; cmd.x = cmd.z = cmd.turn = 0; cmd.robot = cmd.slow = false;
    c.h ??= Math.abs(wrap(sim.heading)) < Math.PI / 2 ? 0 : Math.PI; cmd.face = c.h; const e = Math.abs(wrap(c.h - sim.heading)), go = (x, z = 0) => { cmd.x = x * (sim.tank ? Math.cos(c.h) : 1) / sim.top; cmd.z = sim.tank ? 0 : z / sim.top; }; if (c.phase === 'go' && Math.abs(dx) < s.half[0] + 4 && Math.abs(dz) < s.half[1] && p.y > 3 * IN) c.phase = 'keep';
    if (c.phase === 'go') { // in front of the closer ramp, beside a partner that is already there
      c.dir ??= dx < 0 ? 1 : -1; if (c.z === undefined) { const most = s.half[1] - wide - 1.5, lane = this.f.robots.some(o => o !== this && o.side === this.side) ? Math.min(most, wide + 1.5) : 0, own = (dz < 0 ? -1 : 1) * clamp(Math.abs(dz), lane, most), // with partners: not in the middle, so that two fit side by side
        mates = this.f.robots.filter(o => o !== this && Math.abs(o.me.x / IN - s.at[0]) < s.toe + 12 && Math.abs(o.me.z / IN - s.at[2]) < s.half[1]).map(o => ({ z: o.me.z / IN - s.at[2], r: o.spec.size.w / 2 + ROBOT.bumper + 3 + wide })), all = [own, 0, -most, most, ...mates.flatMap(m => [m.z - m.r, m.z + m.r])].filter(z => Math.abs(z) <= most + 0.01 && mates.every(m => Math.abs(z - m.z) >= m.r - 0.1)); c.z = all.length ? all.reduce((x, y) => Math.abs(y - own) < Math.abs(x - own) ? y : x) : own; }
      const at = [s.at[0] - c.dir * (s.toe + long + 3), s.at[2] + c.z], d = [at[0] - me[0], at[1] - me[1]], r = route(me, at, Math.min(long, wide) + 1.5), to = [r.next[0] - me[0], r.next[1] - me[1]], far = Math.hypot(...to), last = r.next === at; c.still = sim.speed < 0.06 ? (c.still ?? 0) + DT : 0; if (c.still > 1.5) this.hint('Cannot get to the ramp. Is something in the way?');
      const there = Math.abs(d[1]) < 3 && Math.abs(d[0]) < 14; const high = -b.angle * c.dir / D > 5; // this side of the station is up: nobody gets on it here
      if (there && e < 0.08 && !high) { c.phase = 'up'; c.slow = 0; } else if (!sim.tank) this.fly(to, last ? Math.abs(pace(far + 2)) : Math.min(Math.abs(pace(r.far)), Math.abs(pace(far, 4)) + CORNER)); else if (!there && !(last && far < 3)) this.roll(to, cruise(far, r.far)); // a tank turns on the spot there
    } else {
      const mates = this.f.robots.filter(o => o !== this && o.side === this.side && Math.abs(o.me.x / IN - s.at[0]) < s.toe + 6 && Math.abs(o.me.z / IN - s.at[2]) < s.half[1] && o.me.y > 2.5 * IN), ahead = mates.some(o => Math.abs(o.me.z / IN - me[1]) < wide * 2 && (o.me.x / IN - me[0]) * c.dir > 0 && (o.me.x / IN - me[0]) * c.dir < long * 2 + 5); // ahead: it has to push a partner on, gently
      const over = clamp(pace((c.z ?? dz) - dz), -0.5, 0.5); if (c.phase === 'back') { if (-dx * c.dir > s.toe + long + 1 || (c.slow += DT) > 1.5) c.phase = 'go', c.still = 0; else go(-c.dir * UP.speed, 0); }
      if (c.phase === 'up') { c.slow = sim.speed < 0.08 ? c.slow + DT : 0; if (dx * c.dir > -(ahead ? UP.behind : UP.stop)) c.phase = 'keep'; else if (c.slow > 0.7 && -dx * c.dir > s.half[0] - 2) c.phase = 'back', c.slow = 0, c.fast = Math.min(1.8, (c.fast ?? 1) * 1.35); /* stuck at the edge, or with the belly on it: out again, and faster */ else go(c.dir * (ahead && -dx * c.dir < s.half[0] - 1 ? UP.push : UP.speed * (c.fast ?? 1)), over); }
      if (c.phase === 'keep') { // drives to the side that is up, slower when the station starts to move
        const lean = b.angle / D, swing = b.rate / D, calm = Math.abs(lean) < 2 && Math.abs(swing) < 3; c.good = calm ? (c.good ?? 0) + DT : 0; if (c.good > 0.15) c.stay = true; else if (Math.abs(lean) > 2.3) c.stay = false;
        const from = o => o.me.x / IN - s.at[0], close = mates.find(o => Math.abs(o.me.z / IN - me[1]) < wide * 2 - 1 && Math.abs(from(o) - dx) < long * 2 + (o === c.for ? 9 : 4) && Math.abs(from(o)) > UP.behind + 1 && (from(o) - dx) * from(o) > 0), away = close ? -Math.sign(from(close)) : 0; c.for = close;
        if (Math.abs(dx) > UP.edge + 3) { c.stay = false; c.good = 0; c.hung = sim.speed < 0.12 ? (c.hung ?? 0) + DT : Math.max(0, (c.hung ?? 0) - DT); if (c.hung > 2) { c.phase = 'back'; c.dir = -Math.sign(dx); c.slow = c.hung = 0; c.fast = Math.min(1.8, (c.fast ?? 1) * 1.35); } else go(-Math.sign(dx) * UP.room * (1 + c.hung)); } // too far out: first onto the deck. Faster if it hangs on the edge
        else if (away && dx * away < UP.behind) { if (dx * away < UP.behind - 1.5 || !c.stay && !c.good) { c.stay = false; c.good = 0; go(away * UP.room); } } // a partner comes up behind: make room
        else {
        const v = clamp(lean * UP.lean + swing * UP.swing, -UP.most, UP.most) / (1 + mates.length); if (!c.stay && !(v * dx > 0 && Math.abs(dx) > UP.edge)) go(v); // together they move the weight faster, so each goes slower. Nobody leaves the deck
        } if (c.stay && c.good > 0.5 && !c.said) { c.said = true; this.say('Balanced'); }
      }
    }
    this.goals(); this.move();
  }
  /** The joints go to their goals. */
  move() {
    const { spec } = this; let goal = null; if (this.rig.rules.length) { const at = {}, to = {}; for (const k in this.j) at[k] = this.j[k].at, to[k] = this.j[k].to; goal = allowed(this.rig, at, to); }
    for (const k in this.j) {
      const j = this.j[k], [most, acc, lo, hi] = spec.joints[k], e = clamp(goal ? goal[k] : j.to, lo, hi) - j.at, want = Math.sign(e) * Math.min(most, Math.sqrt(2 * acc * 0.8 * Math.abs(e)));
      j.v += clamp(want - j.v, -acc * DT, acc * DT); const move = j.v * DT; if (Math.abs(e) < 0.02 && Math.abs(j.v) < 2 * acc * DT) j.at += e, j.v = 0; else j.at += move;
    }
    if (this.tines.length && !this.sim.shell.includes(this.tines[0])) { this.tines = []; this.fork(this.rig.forks); } // the page took another robot for a moment (pictures, speeds), and that removed every shape of this one
    if (this.tines.length) { const down = Math.abs(this.j[this.rig.forks.joint].at - this.forkAt) < 4; if (this.tines[0].isEnabled() !== down) for (const c of this.tines) c.setEnabled(down); } // degrees
    this.now = this.reach();
  }

  // --- taking pieces
  /** Is the empty gripper in front of the chute? The opening is 18 in tall. A guess: 8 in to the side. */
  atChute(s) { if (this.arriving) return false; const r = this.now ?? this.reach(), t = r[this.wants] ?? r.main, p = this.world(t.at).map((v, i) => v / IN - s.at[i]), out = dot(p, s.n), side = p[0] * -s.n[2] + p[2] * s.n[0]; return out > -6 && out < 14 && Math.abs(side) < 8 && p[1] > -4 && p[1] < 22; }
  /** Is the empty gripper around the piece on the shelf? Guesses: 4 in to each side, 5 in up or down. */
  atShelf(s) { const t = this.now[s.piece.kind]; if (!t) return false; const at = this.f.spot(s.piece).p, d = this.world(t.at).map((v, i) => (v - at[i]) / IN), up = rot(this.sim.body.rotation(), t.up); return Math.hypot(d[0], d[2]) < 4 && Math.abs(d[1]) < 5 && (s.piece.kind === 'cube' || (s.lie ? dot(up, s.n) : up[1]) > 0.7); }
  /** Takes a game piece from the floor, a shelf or the chute. */
  grab() {
    if (this.held || this.over || this.climbs || this.gone !== null && this.t - this.gone < 0.5) return; const { f, pose } = this, kind = this.wants, from = (list, near, stay) => { const s = list.find(s => s.side === this.side && s.piece?.kind === kind && near(s)); if (s) { s.next = this.t + AGAIN; this.got(s.piece, false, stay); } };
    if (pose.startsWith('shelf')) { if (!this.arriving) from(f.trays, s => f.shelves[s.i] > OUT * 0.9 && this.atShelf(s), 0.25); }
    else if (pose.startsWith('chute')) from(f.chutes, s => this.t - s.piece.since > SLIDE && this.atChute(s), 0.15);
    else if (this.sucking && /^(floor|tip)/.test(pose)) this.gather(kind);
  }
  /** Takes what lies on the carpet in front of the tool. */
  gather(kind) {
    const { rig, now: r } = this, fl = rig.tools.floor, low = !!fl?.pieces?.includes(kind), t = low ? r.low : r[kind]; if (!t) return; const q = this.sim.body.rotation(), back = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, o = arr(this.me), wide = low ? fl.wide ?? 8 : 5; // guesses: rollers reach over their width, a gripper 5 in to each side
    const flat = Math.hypot(t.dir[0], t.dir[2]), side = flat > 0.1 ? [-t.dir[2] / flat, 0, t.dir[0] / flat] : [0, 0, 1], up = cross(side, t.dir);
    for (const b of kind === 'cone' ? this.f.cones : this.f.cubes) {
      if (b.where !== 'field') continue; const p = b.body.translation(); if (Math.hypot(p.x - o[0], p.z - o[2]) > 1.4 || p.y > 0.6) continue; const l = rot(back, arr(p).map((v, i) => v - o[i])).map((v, i) => (v - t.at[i]) / IN), a = dot(l, t.dir); if (a < -8 || a > 6.5 || Math.abs(dot(l, up)) > 6.5 || Math.abs(dot(l, side)) > wide) continue;
      if (kind === 'cone') { // the tool has to fit to the cone: one that stands, or one that lies with its tip in the right direction
        const stands = lying(b) === 'up', fit = dot(rot(back, rot(b.body.rotation(), [0, 1, 0])), t.up); if (stands !== (this.pose === 'floorCone')) continue; if (fit < (stands ? 0.5 : TIP)) { if (!stands) this.hint('The cone points the wrong way'); continue; }
      }
      return this.got(b, low);
    }
  }
}
const TIP = Math.cos(60 * D); // how far the tip of a lying cone may point away from what the tool needs: a guess
const UP = { stop: 16, behind: 17.5, edge: 19, speed: 1.3, push: 0.7, room: 0.45, lean: 0.03, swing: 0.01, most: 0.45 }; // the charge station button: inches before the middle where the balance begins (behind: with a partner in front), and where a robot stops going out; m/s alone, behind a partner, and to make room for one; m/s for each degree and for each degree per second. Tuned in the sim
for (const k of ['cones', 'cubes', 'nodes', 't', 'clock', 'running', 'match', 'over', 'score']) Object.defineProperty(Game.prototype, k, { get() { return this.f[k]; }, set(v) { this.f[k] = v; } });
