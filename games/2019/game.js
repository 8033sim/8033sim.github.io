// Cargo, hatch panels, arm, scoring and match clock on top of the driving physics. No graphics here.
import { IN, HALF_L, HALF_W } from './field.js';
import { DT, ROBOT } from '../../src/drive.js';
import { tool, allowed } from '../../src/rig.js';
import { NAMES } from './poses.js';
import { HAB, length, level, place, spot } from './climb.js';
import { clash } from '../../src/room.js';

const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), G = 9.81;
const rot = (q, [a, b, c]) => { const { x, y, z, w } = q, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
const xyz = v => ({ x: v[0], y: v[1], z: v[2] }), arr = v => [v.x, v.y, v.z], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const BALL = { r: 6.5 * IN, mass: 0.45, bounce: 0.6, grip: 0.8 }; // 13 in: manual. Weight (1 lb), bounce and grip are guesses
const AIR = 0.12; // how much the air slows a ball: a guess
export const PANEL = { r: 9.5, hole: 3, thick: 0.1875, mass: 0.45 }; // inches: manual. Weight is a guess
const TWIN = { r1: 'h1', r2: 'h2', r3: 'h3', ship: 'hship' }; // the same button places what the robot holds
export const CARGO = 72, DISCS = 64; // how many of each the sim has
export const MATCH = 150, POINTS = 3, PANEL_POINTS = 2, FLOORS = 15; // seconds, points, and when the floors of the cargo ship tilt: manual

/** A bay holds one cargo and has a hatch. A port (rocket front, or the open top of a ship bay) leads to its bays. at: inches, n: direction out. */
export function field() {
  const bays = [], ports = [];
  for (const side of ['blue', 'red']) {
    const k = side === 'blue' ? 1 : -1, f = ([x, y, z]) => [k * x || 0, y, k * z || 0];
    const bay = (level, at, n, rest, out) => { const b = { side, level, at: f(at), n: f(n), rest: f(rest), out: f(out), panel: null, ball: null, since: 0 }; bays.push(b); return b; };
    for (const s of [-1, 1]) for (const level of [1, 2, 3]) {
      const up = 28 * (level - 1), own = [-1, 1].map(e => bay(level, [-96 + e * 14.75, 19 + up, s * 140.35], [e * 0.877, 0, -s * 0.481], [-96 + e * 9, 20.5 + up, s * 141], [-96 + e * (14.75 + 6), 18.3 + up, s * (140.35 - 3.3)]));
      ports.push({ kind: 'port', side, level, at: f([-96, 27.5 + up, s * 131]), n: f([0, 0, -s]), bays: own });
    }
    const ship = (at, n, top) => ports.push({ kind: 'top', side, level: 'ship', at: f(top), n: f(n), bays: [bay('ship', at, n, [at[0] - n[0] * 8, 15.5, at[2] - n[2] * 8], [at[0] + n[0] * 6.8, 15, at[2] + n[2] * 6.8])] });
    for (const s of [-1, 1]) for (const x of [-64.4, -42.6, -20.9]) ship([x, 19, s * 27.9], [0, 0, s], [x, 31.5, s * 23.7]);
    for (const s of [-1, 1]) ship([-104.9, 19, s * 11.15], [-1, 0, 0], [-100.4, 31.5, s * 11.15]);
  }
  return { bays, ports };
}
/** at: chute for cargo. The panel hangs below it, its middle 19 in high. */
export const CHUTES = ['blue', 'red'].flatMap(side => [-1, 1].map(s => ({ side, at: [(side === 'blue' ? -1 : 1) * HALF_L, 44, s * 135.1], n: [side === 'blue' ? 1 : -1, 0, 0] })));
export const PINS = CHUTES.map(c => ({ side: c.side, at: [c.at[0] + c.n[0] * 1.1, 19, c.at[2]], n: c.n }));

/** Does a ball at p (m) with speed v go in? */
export function enters(g, p, v, slack = 3.5) {
  const d = p.map((c, i) => c / IN - g.at[i]), out = dot(d, g.n), along = g.n[0] ? d[2] : d[0];
  if (g.kind === 'port') return out > -4 && out < 7.9 && Math.hypot(along, d[1]) < slack && dot(v, g.n) < 0.3; // 16 in hole, 13 in ball, 2 in for the soft ball
  return Math.abs(along) < 8.5 && out > -13 && out < 5.5 && d[1] > 3 && d[1] < 8 && v[1] < 0.5;
}

/** Does a ball that starts at p (m) with speed v reach one of these goals? */
export function lands(goals, p, v) {
  p = [...p]; v = [...v]; const h = 1 / 120;
  for (let i = 0; i < 80 && p[1] > 0; i++) {
    for (const g of goals) {
      if (g.kind === 'top') { const d = p.map((c, n) => c / IN - g.at[n]), out = dot(d, g.n); if (out > 3 && out < 11 && Math.hypot(out - 4.2, d[1]) < 6.6) return false; } // hits the edge of the ship
      if (enters(g, p, v, 2.8)) return true; // a little stricter than the hole: Ready must mean that it goes in
      if (g.kind === 'port') { const d = p.map((c, n) => c / IN - g.at[n]), out = dot(d, g.n); if (out < 6 && out > -8 && Math.hypot(d[0], d[1]) < 14) return false; } // hits the wall next to the hole
      if (g.kind === 'top' && i === 0) { const d = p.map((c, n) => c / IN - g.at[n]), out = dot(d, g.n), along = g.n[0] ? d[2] : d[0]; if (Math.abs(along) < 7 && out > -5 && out < 4 && d[1] > 6 && d[1] < 20) return true; } // above the bay: it falls in
    }
    v[1] -= G * h; for (let n = 0; n < 3; n++) v[n] /= 1 + AIR * h, p[n] += v[n] * h;
  }
  return false;
}

/** Everything that all robots of a match share: game pieces, bays, points and the clock. */
/** Speed of auto align, m/s, when there are so many inches to go: as fast as the robot can still brake, and soft at the end. */
const pace = (left, brake = 4, soft = 0.2) => Math.sign(left) * Math.min(Math.abs(left) * soft, Math.sqrt(2 * brake * Math.abs(left) * IN));
/** What the side bays of each cargo ship start with. */
export const cleanSetup = s => { const one = k => (typeof s === 'string' ? s : s?.[k]) === 'panels' ? 'panels' : 'cargo'; return { blue: one('blue'), red: one('red') }; };
export const HOLDS = ['panel', 'cargo']; // what a robot can start with, the normal one first
/** Poses that a driver can ask for over the network. The others a robot takes by itself. */
export const NET_POSES = Object.keys(NAMES).filter(p => !['feed', 'carry', 'hcarry'].includes(p));
/** Does this robot have its piece still in the floor intake? */
export const lowered = g => !!g.rig && g.pose === 'floor';
export class Field {
  constructor(R, world) {
    this.R = R; this.world = world; Object.assign(this, field()); this.balls = []; this.panels = []; this.robots = []; this.setup = cleanSetup(); this.remote = false; this.t = 0;
    this.pins = PINS.map(p => ({ ...p, panel: null, next: 0 })); this.bays.forEach((b, i) => { b.i = i; }); this.pins.forEach((p, i) => { p.i = i; });
    for (let i = 0; i < CARGO; i++) {
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(AIR).setAngularDamping(0.7));
      world.createCollider(R.ColliderDesc.ball(BALL.r).setMass(BALL.mass).setFriction(BALL.grip).setRestitution(BALL.bounce).setFrictionCombineRule(R.CoefficientCombineRule.Max).setRestitutionCombineRule(R.CoefficientCombineRule.Max).setCollisionGroups(0x00020003), body);
      this.balls.push({ i, body, kind: 'cargo', where: 'none', since: 0, pile: null, low: BALL.r });
    }
    for (let i = 0; i < DISCS; i++) { // panels are only bodies while they fall or lie on the carpet
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(0.3).setAngularDamping(1.5)); body.setEnabled(false);
      world.createCollider(R.ColliderDesc.cylinder(0.2 * IN, PANEL.r * IN).setMass(PANEL.mass).setFriction(0.4).setRestitution(0.1).setCollisionGroups(0x00020003), body);
      this.panels.push({ i, body, kind: 'panel', where: 'none', since: 0, pile: null, null: false, spin: true, low: 0.002 });
    }
    this.all = [...this.balls, ...this.panels];
  }
  // --- for the network: what is not a robot and not a game piece
  extra() { return [this.stocks.blue, this.stocks.red]; } setExtra([b, r]) { this.stocks.blue = b; this.stocks.red = r; }
  // --- field setup
  put(b, where, p, v = [0, 0, 0]) { if (b.pile != null) { b.pile = null; b.body.setBodyType(this.R.RigidBodyType.Dynamic, true); } b.where = where; b.since = this.t; const on = where === 'field'; b.body.setEnabled(on); if (p) b.body.setTranslation(xyz(p), on); if (on) { b.body.setLinvel(xyz(v), true); b.body.setAngvel({ x: 0, y: 0, z: 0 }, true); } }
  newField(match = false) {
    this.t = 0; this.clock = 0; this.running = !match; // the clock of a match starts with the first move of the driver
    this.match = match; this.over = false; this.score = { blue: 0, red: 0 }; this.stocks = { blue: 11, red: 11 }; this.discs = { blue: 19, red: 19 }; for (const g of this.robots) g.fresh();
    for (const b of this.bays) b.panel = b.ball = null;
    for (const p of this.panels) this.put(p, 'none', [0, -5, 0]);
    this.balls.forEach(b => this.put(b, 'none', [0, -5, 0]));
    let i = 0; // depots: 6 in each, 4 on the carpet and 2 on top
    for (const k of [-1, 1]) for (const s of [-1, 1]) for (const [d, side, y] of [[6.8, 70.6, 6.5], [16.8, 79.2, 6.5], [26.9, 70.6, 6.5], [37, 79.2, 6.5], [16.8, 69, 14.7], [26.9, 80.8, 14.7]]) this.put(this.balls[i++], 'field', [k * (HALF_L - d) * IN, y * IN, s * side * IN]);
    this.balls.forEach((b, n) => { b.pile = n < 24 ? Math.floor(n / 6) : null; if (b.pile !== null) b.body.setBodyType(this.R.RigidBodyType.Fixed, false); }); // a pile rests until a robot comes near
    // cargo ship: cargo in the two front bays. The six side bays start with cargo or with null panels, as the teams choose (manual 5.1)
    for (const b of this.bays) if (b.level === 'ship') { if (b.n[2] && this.setup[b.side] === 'panels') this.hang(this.free(this.panels), b, true); else this.store(this.balls[i++], b); }
    for (const p of this.pins) { p.panel = null; p.next = 0; this.hangPin(p); }
    for (const g of this.robots) g.load();
  }
  free(list) { return list.find(b => b.where === 'none'); }
  hang(p, bay, isNull = false) { this.put(p, 'placed'); p.bay = bay; p.null = isNull; bay.panel = p; }
  hangPin(pin) { const p = this.free(this.panels); if (p) { this.put(p, 'pins'); p.bay = pin; p.null = false; pin.panel = p; } }
  store(b, bay) { this.put(b, 'bay'); b.bay = bay; bay.ball = b; bay.since = this.t; }
  /** Points come from the state of the field, as in the manual: 2 for a panel, 3 for cargo in a bay with a panel or null panel. by: the robot that did it. */
  sum() { const now = { blue: 0, red: 0 }; for (const b of this.bays) if (b.panel) now[b.side] += (b.panel.null ? 0 : PANEL_POINTS) + (b.ball ? POINTS : 0); return now; }
  tally(by) {
    const was = this.score, now = this.score = this.sum(); const g = by ?? (this.robots.length === 1 ? this.robots[0] : null), more = g ? now[g.side] - was[g.side] : 0;
    if (more > 0 && this.t > 0) { g.count++; g.points += more; g.cycle = g.lastScore === null ? null : this.t - g.lastScore; g.lastScore = this.t; g.say('+' + more); }
  }
  get left() { return Math.max(0, MATCH - this.clock); }
  /** Points of an alliance for its robots on the HAB. They count from the end game on, or at any time in practice. */
  hab(side) { return this.robots.reduce((n, g) => n + (g.side === side ? g.hab : 0), 0); }

  /** One step of everything. */
  step() {
    const all = this.robots, live = all.filter(g => !g.puppet);
    if (this.match && this.left === 0 && !this.over) { this.over = true; for (const g of all) { g.intake(false); g.say('Match over'); } }
    this.wake(); for (const g of all) g.before(); this.pieces();
    for (const g of all) g.sim.push(); this.world.step(); for (const g of all) g.sim.after(); this.t += DT; if (this.running && !this.over) this.clock += DT;
    for (const g of live) g.grab(); this.refill(live); for (const g of live) g.ask(); if (!this.remote) for (const g of all) g.rank();
  }
  /** A pile of cargo starts to roll when a robot is about to touch it. Not earlier: one ball rolls to the loading station and blocks it. */
  wake() {
    for (const b of this.balls) if (b.pile != null) { const c = b.body.translation(); if (this.robots.some(g => Math.hypot(c.x - g.me.x, c.z - g.me.z) < 0.88)) { const n = b.pile; for (const o of this.balls) if (o.pile === n) { o.pile = null; o.body.setBodyType(this.R.RigidBodyType.Dynamic, true); } } }
  }
  /** Goals, and balls that left the field go back to the human player. */
  pieces() {
    for (const b of this.balls) {
      if (b.where !== 'field' || b.pile !== null) continue;
      const at = arr(b.body.translation()), v = arr(b.body.linvel());
      b.body.setLinearDamping(at[1] < 7.5 * IN && Math.hypot(...v) < 0.25 ? 1.5 : AIR); // the carpet stops a slow ball
      const g = this.ports.find(g => Math.abs(at[0] / IN - g.at[0]) < 14 && g.bays.some(b => !b.ball) && enters(g, at, v));
      if (g) { // the ramps in a rocket lead to both sides: the ball follows its side, a ball in the middle goes behind a panel
        const lean = (at[0] / IN - g.at[0]) + v[0] * 2, open = g.bays.filter(c => !c.ball), own = open.filter(c => (c.at[0] - g.at[0]) * lean > 0), good = open.filter(c => c.panel);
        this.store(b, g.kind === 'top' ? open[0] : Math.abs(lean) < 1 && good.length ? good[0] : own[0] ?? open[0]); this.tally(b.by); continue;
      }
      // a ball that lies on a robot rolls off
      for (const { me } of this.robots) { const on = [at[0] - me.x, at[2] - me.z], far = Math.hypot(...on); if (far < 0.5 && at[1] > 0.3 && at[1] < 0.5 && Math.abs(v[1]) < 0.3) b.body.applyImpulse({ x: on[0] / (far || 1) * BALL.mass * 2 * DT, y: 0, z: on[1] / (far || 1) * BALL.mass * 2 * DT }, true); }
      if (!this.remote && (at[1] < -1 || Math.abs(at[0]) > (HALF_L + 6) * IN || Math.abs(at[2]) > (HALF_W + 6) * IN)) { this.put(b, 'none', [0, -5, 0]); this.stocks[at[0] < 0 ? 'blue' : 'red']++; }
    }
    // a bay without a panel loses its cargo. The floors of the cargo ship hold it for the first 15 s
    if (!this.remote) for (const b of this.bays) if (b.ball && !b.panel && this.t - b.since > 0.6 && (b.level !== 'ship' || this.clock > FLOORS)) { const c = b.ball; b.ball = null; c.bay = null; this.put(c, 'field', b.out.map(v => v * IN), [b.n[0] * 0.8, 0, b.n[2] * 0.8]); }
  }
  /** Panels at the loading stations. */
  refill(live) {
    for (const pin of this.pins) {
      if (!this.remote && !pin.panel && this.t > pin.next && (this.discs[pin.side] > 0 || !this.match)) { this.discs[pin.side]--; this.hangPin(pin); }
      if (pin.panel) for (const g of live) if (g.pose === 'hload' && !g.held && !this.over && pin.side === g.side && !g.arriving && g.fits(pin)) { g.take(pin.panel); pin.panel = null; pin.next = this.t + 2; g.back = this.t + 0.15; if (g.j.jaw) g.j.jaw.to = 1; break; }
    }
  }
  // --- for a match over the network: where a piece is, as one number
  code(b) { return b.where === 'none' ? 0 : b.where === 'field' ? 1 : (b.where === 'held' ? 100 + b.owner.id : b.where === 'pins' ? 300 + b.bay.i : 200 + b.bay.i) + (b.null ? 1000 : 0); }
  setCode(b, code) {
    if (b.where === 'held' && b.owner?.held === b) b.owner.held = null; if (b.bay) { if (b.bay.panel === b) b.bay.panel = null; if (b.bay.ball === b) b.bay.ball = null; b.bay = null; }
    const c = code % 1000; if (b.kind === 'panel') b.null = code >= 1000;
    if (c < 2) this.put(b, c ? 'field' : 'none', c ? null : [0, -5, 0]);
    else if (c < 200) { const g = this.robots.find(g => g.id === c - 100); this.put(b, 'held', [0, -5, 0]); b.owner = g ?? { id: c - 100 }; if (g) { if (g.held && g.held !== b) this.put(g.held, 'none', [0, -5, 0]); g.held = b; } }
    else { const bay = (c < 300 ? this.bays : this.pins)[c % 100], key = b.kind === 'panel' ? 'panel' : 'ball'; if (bay[key]) { bay[key].bay = null; this.put(bay[key], 'none', [0, -5, 0]); } this.put(b, c >= 300 ? 'pins' : b.kind === 'panel' ? 'placed' : 'bay'); b.bay = bay; bay[key] = b; bay.since = this.t; }
  }
  /** Takes a robot out of the match. What it holds falls to the ground. */
  remove(g) {
    this.robots = this.robots.filter(o => o !== g); if (g.held) { const p = g.sim.body.translation(); this.put(g.held, 'field', [p.x, p.y + 0.4, p.z]); g.held = null; }
    this.world.removeRigidBody(g.sim.body); if (g.fork) this.world.removeRigidBody(g.fork);
  }
}

/** One robot in a match: arm, what it holds, and what its driver asks for. Alone it makes its own field. puppet: another player drives it, and the server says how. */
export class Game {
  constructor(sim, side = 'blue', shared = null, id = 0) {
    this.sim = sim; this.side = side; this.R = sim.R; this.id = id; this.puppet = false; this.f = shared ?? new Field(sim.R, sim.world); this.pose = 'stow'; this.autoAim = true; this.align = null; this.pilot = null; this.up = 0; this.hab = 0; this.start = { setup: cleanSetup(), hold: 'cargo' };
    this.use(); this.fresh();
    const R = this.R; this.tool = sim.world.createCollider(R.ColliderDesc.cuboid(7 * IN, 3 * IN, 6.5 * IN).setDensity(0).setFriction(0.1).setRestitution(0).setCollisionGroups(0x00040001), sim.body);
    this.f.robots.push(this); if (!shared) this.newField();
  }
  /** Takes the arm and the poses of the robot that the drive simulation has now. */
  use() { const s = this.spec = this.sim.robot; this.poses = s.poses; this.rig = s.rig ?? null; this.flip = 0; this.pose = 'stow'; this.j = {}; for (const k in s.joints) this.j[k] = { at: 0, v: 0, to: 0 }; if (s.only) this.hatch = s.only === 'panel'; this.setUp(0);
    if (this.fork) this.f.world.removeRigidBody(this.fork); this.fork = null; const d = s.climb?.deck; if (!d) return; // the forks of the Elevator Operator carry the bumpers of a partner. Wheels do not feel them
    const R = this.R, w = this.f.world; this.fork = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()); w.createCollider(R.ColliderDesc.cuboid((d.x[1] - d.x[0]) / 2 * IN, 0.5 * IN, d.half * IN).setFriction(1).setFrictionCombineRule(R.CoefficientCombineRule.Max).setCollisionGroups(0x00100008), this.fork); this.fork.setEnabled(false); }
  /** Does the intake take cargo at the loading station? Some robots cannot take it from the floor. */
  get feeds() { return !!this.poses.load && (!!this.feed || !this.poses.floor || !!this.rig && this.rig.tools.floor.piece !== 'cargo'); }
  get me() { return this.sim.body.translation(); }
  get stock() { return this.f.stocks[this.side]; } get panelStock() { return this.f.discs[this.side]; } get left() { return this.f.left; }
  put(...a) { this.f.put(...a); } free(list) { return this.f.free(list); } hang(...a) { this.f.hang(...a); } store(...a) { this.f.store(...a); } hangPin(p) { this.f.hangPin(p); } tally() { this.f.tally(this); } step() { this.f.step(); }
  newField(match = false) { this.f.setup = { ...this.start.setup }; this.f.newField(match); }
  /** Forgets the last match. */
  fresh() { this.count = 0; this.points = 0; this.cycle = null; this.lastScore = null; this.wait = 0; this.held = null; this.gone = null; this.back = null; this.busy = 0; this.next = null; this.event = this.caught = null; this.align = this.pilot = null; this.sucking = false; this.parked = false; this.setUp(0); this.dir = 0; this.want = this.spent = this.sink = this.out = false; this.way = null; this.hab = this.warned = 0; }
  /** Starts with one game piece and the arm down. */
  load() { this.take(this.free((this.spec.only ?? this.start.hold) === 'panel' ? this.panels : this.balls)); this.setPose('stow'); for (const k in this.j) Object.assign(this.j[k], { at: this.j[k].to, v: 0 }); this.event = this.caught = null; }
  /** The server says that this robot has a piece which this browser missed. */
  received() { this.caught = { t: this.f.t }; this.busy = this.f.t + (this.rig ? this.pose === 'floor' && this.poses.feed ? this.rig.feed : 0 : this.spec.handoff ?? 0); this.back = this.f.t + 0.1; }
  take(b) { this.put(b, 'held', [0, -5, 0]); b.owner = this; b.by = null; b.bay = null; this.held = b; this.caught = { t: this.t }; }
  setPose(name) {
    const all = this.poses;
    if (this.held?.kind === 'panel') name = TWIN[name] ?? (name === 'load' || name === 'hload' || name === 'floor' ? 'stow' : name);
    if (!all[name] && !this.held && all[TWIN[name]]) name = TWIN[name];
    if (!all[name]) return this.say(name === 'load' && all.floor && !this.spec.only ? 'This robot takes cargo from the floor' : 'This robot does not reach that high');
    if (this.t < this.busy) { this.next = name; return; } // the game piece is still on its way through the robot
    this.pose = name; this.back = null; const p = all[name]; if (!p.aim && this.spec.turret) this.j[this.rig?.turret ?? 'turret'].to = 0; if (this.rig) return this.goals(); this.j.jaw.to = this.held?.kind === 'panel' || name === 'hload' ? 1 : 0; this.j.mouth.to = name === 'floor' ? 1 : name === 'load' && this.spec.chute ? 0.35 : 0; this.goals();
  }
  /** Goals of lift and arm. A robot that scores to both sides mirrors the pose. */
  goals() {
    if (this.rig && this.climbs) { const to = this.spec.climb.steps[0].to; for (const k in this.j) if (k !== this.rig.turret) this.j[k].to = to[k] ?? this.poses.stow.ways[0].to[k] ?? 0; return; }
    if (this.rig) { // a ported robot: one of the ways of the pose. It hands a piece over, or carries it, in a pose of its own
      const all = this.poses, own = this.t < this.busy ? all.feed : this.pose === 'stow' && this.held ? all[this.held.kind === 'panel' ? 'hcarry' : 'carry'] : null, w = (own ?? all[this.pose]).ways, to = (w[this.flip] ?? w[0]).to;
      for (const k in this.j) if (k !== this.rig.turret) this.j[k].to = to[k] ?? 0; return;
    }
    this.bend();
  }
  bend() { const p = this.poses[this.pose], flip = this.flip && p.aim && !p.face; this.j.lift.to = p.lift; this.j.arm.to = p.arm; this.j.wrist.to = (flip ? 180 - p.tilt : p.tilt) - p.arm; }

  // --- where things are
  /** Points of the arm in robot axes (m), and the direction of the intake. */
  reach() {
    if (this.rig) {
      const at = {}, put = t => ({ at: t.p.map(v => v * IN), dir: t.d }); for (const k in this.j) at[k] = this.j[k].at; const w = this.poses[this.pose].ways, back = !!(w[this.flip] ?? w[0]).back;
      const c = tool(this.rig, 'cargo', at, back), p = tool(this.rig, 'panel', at), low = tool(this.rig, 'floor', at), a = put(c ?? p), b = put(p ?? c); return { hold: a.at, dir: a.dir, plate: b.at, plateDir: b.dir, low };
    }
    const { turret, lift, arm, wrist } = this.j, s = this.spec, a = arm.at * D, b = (arm.at + wrist.at) * D, t = (turret.at + (s.plane ?? 0)) * D;
    const turn = (x, y) => [x * Math.cos(t) * IN, y * IN, -x * Math.sin(t) * IN], wx = s.base[0] + s.length * Math.cos(a), wy = s.base[1] + lift.at + s.length * Math.sin(a);
    const from = ([d, up, more = 0]) => { const c = b + more * D; return turn(wx + d * Math.cos(c) - up * Math.sin(c), wy + d * Math.sin(c) + up * Math.cos(c)); }, way = c => turn(Math.cos(c), Math.sin(c)).map(v => v / IN), pb = b + s.panel[2] * D;
    return { at: turn, wx, wy, tilt: b, turn: t, panelTilt: s.rear ? Math.PI : pb, plate: s.rear ? turn(-s.rear[0], s.rear[1]) : from(s.panel), plateDir: s.rear ? turn(-1 / IN, 0) : way(pb), dir: way(b), hold: from(s.hold) };
  }
  world(p) { const t = this.sim.body.translation(); return rot(this.sim.body.rotation(), p).map((v, i) => v + arr(t)[i]); }
  /** Speed of a point of the robot. */
  moving(p) { const c = arr(this.sim.body.worldCom()), l = arr(this.sim.body.linvel()), w = arr(this.sim.body.angvel()), r = p.map((v, i) => v - c[i]); return [l[0] + w[1] * r[2] - w[2] * r[1], l[1] + w[2] * r[0] - w[0] * r[2], l[2] + w[0] * r[1] - w[1] * r[0]]; }
  launch(still = false) { const r = this.reach(), p = this.world(r.hold), out = this.poses[this.pose].out ?? 0, d = rot(this.sim.body.rotation(), r.dir), m = still ? [0, 0, 0] : this.moving(p); return { p, v: d.map((c, i) => c * out + m[i]) }; }
  /** Has the port a bay without cargo? */
  room(g) { return g.bays.some(b => !b.ball); }
  /** Will cargo stay? Only behind a panel. */
  covered(g) { return g.bays.some(b => !b.ball && b.panel); }
  /** The open goals of a pose. */
  open(pose) { const { aim, panel } = this.poses[pose]; return (aim === 'load' ? CHUTES : aim === 'hload' ? this.pins : panel ? this.bays.filter(b => b.level === aim && !b.panel) : this.ports.filter(g => g.level === aim && this.room(g))).filter(g => g.side === this.side); }
  /** The closest goal of a list that the robot stands in front of. */
  closest(list, near = 3) {
    const me = arr(this.sim.body.translation()); let best = null;
    for (const g of list) { const d = [g.at[0] * IN - me[0], 0, g.at[2] * IN - me[2]], far = Math.hypot(d[0], d[2]); if (far < near && -dot(d, g.n) > 0.15) near = far, best = { goal: g, d, far }; }
    return best;
  }
  /** The open goal that the turret looks at. */
  target() { return this.poses[this.pose].aim ? this.closest(this.open(this.pose)) : null; }

  // --- auto align: while the driver holds the button, the robot drives itself in front of a goal and stops when it can score
  /** side: 'left' or 'right' hatch, seen by someone who looks at the rocket. null: off. */
  setAlign(side) {
    if (this.climbs) side = null; if (side === this.align) return; this.align = side; this.pilot = null; if (!side || this.over) return;
    if (!this.poses[this.pose].aim && !(this.pose === 'floor' && !this.poses.load && !this.held)) { // no height chosen yet: the lowest place of the closest goal
      const names = !this.held ? [!this.hatch && (this.feeds || !this.poses.hload) ? 'load' : 'hload'] : this.held.kind === 'panel' ? ['h1', 'hship'] : ['r1', 'ship'], best = names.filter(n => this.poses[n]).map(n => [n, this.closest(this.open(n), 5)]).filter(v => v[1]).sort((a, b) => a[1].far - b[1].far)[0];
      if (best) this.setPose(best[0]);
    }
    this.pilot = { goal: this.lock(), near: false, stop: null, had: this.held }; if (!this.pilot.goal) { this.pilot = null; this.say('Nothing to align to here'); }
  }
  /** The goal for auto align. A rocket and the front of the ship have a left and a right one. */
  lock() {
    const chute = this.pose === 'floor', list = chute ? CHUTES.filter(c => c.side === this.side) : this.poses[this.pose].aim ? this.open(this.pose) : [], best = this.closest(list, chute ? 2.6 : 5)?.goal; if (!best) return null;
    const pair = list.filter(g => typeof g.level === 'number' && g.level !== undefined || g.level === 'ship' && g.n[0] && best.n[0]).filter(g => Math.hypot(g.at[0] - best.at[0], g.at[2] - best.at[2]) < 32); if (pair.length < 2) return best;
    const f = [0, 2].map(i => -pair.reduce((s, g) => s + g.n[i], 0)), right = g => -g.at[0] * f[1] + g.at[2] * f[0]; pair.sort((a, b) => right(a) - right(b)); return this.align === 'left' ? pair[0] : pair[pair.length - 1];
  }
  /** Auto align for a tank that scores to its side: it drives along the wall and stops beside the goal. gap: how far the middle of the robot stays away from it. */
  beside(d, h, gap) {
    const { sim, pilot: a } = this, { cmd } = sim, n = a.goal.n, wrap = v => Math.atan2(Math.sin(v), Math.cos(v)), IN1 = 1 / IN, fwd = [Math.cos(h), -Math.sin(h)], top = sim.top * cmd.limit, ahead = (d[0] * fwd[0] + d[2] * fwd[1]) * IN1, off = -dot(d, n) * IN1 - gap, me = [a.goal.at[0] - d[0] * IN1, a.goal.at[2] - d[2] * IN1], calm = !this.arriving && this.t >= this.busy;
    cmd.turn = cmd.z = 0; cmd.robot = cmd.slow = false; cmd.face = h; cmd.x = 0;
    if (a.kick > 0) { a.kick -= DT; cmd.face = null; cmd.x = a.way * 0.35; return; } // cannot turn here, for example on the cable protector: roll a little first
    const stuck = moving => { a.idle = moving && sim.speed < 0.04 && Math.abs(sim.body.angvel().y) < 0.08 ? (a.idle ?? 0) + DT : 0; if (a.idle > 0.5) a.idle = 0, a.kick = 0.45, a.way = -(a.way ?? -1); };
    if (!a.near) { // first to the start of the line
      const spot = gap > Math.hypot(sim.size.l / 2, sim.size.w / 2) + 3.25, run = Math.abs(a.goal.at[0]) > 300 ? 34 : 42; if (spot) a.end = [0, 1].map(i => a.goal.at[i * 2] + n[i * 2] * gap); // room to turn there, or a line along the wall
      a.end ??= [1, -1].map(s => [0, 1].map(i => a.goal.at[i * 2] + n[i * 2] * (gap + 6) + s * run * fwd[i])).filter(p => Math.abs(p[1]) < 142 && Math.abs(p[0]) < 306).sort((p, q) => Math.hypot(p[0] - me[0], p[1] - me[1]) - Math.hypot(q[0] - me[0], q[1] - me[1]))[a.tries % 2 && 1] ?? me;
      const mid = Math.sign(a.goal.at[0]) * 96, past = typeof a.goal.level === 'number' && Math.abs(me[1]) > 88 && Math.abs(me[0] - mid) > 28 && (me[0] - mid) * (a.end[0] - mid + (a.goal.at[0] - mid)) < 0, point = past ? [mid + Math.sign(me[0] - mid) * 26, Math.sign(me[1]) * 78] : a.end; // first past the front of the rocket
      const to = [point[0] - me[0], point[1] - me[1]], far = Math.hypot(...to), e = Math.abs(wrap(h - sim.heading)); const miss = spot && far < 7 && Math.abs(to[0] * Math.cos(sim.heading) - to[1] * Math.sin(sim.heading)) < 0.6; if (!past && (spot ? a.turn ||= far < 1 || miss && Math.abs(off) < 1 : far < 4 || Math.abs(off - 3) < 5 && Math.abs(ahead) < 60 && Math.abs(ahead) > 12 && e < 0.25)) { a.near = calm && e < 0.1; if (a.near) a.turn = false; stuck(e > 0.12); return; }
      let w = Math.atan2(-to[1], to[0]), s = 1; if (Math.abs(wrap(w - sim.heading)) > Math.PI / 2) w += Math.PI, s = -1; const bad = Math.abs(wrap(w - sim.heading)); cmd.face = w; cmd.x = s * clamp(1.25 - bad / 0.8, 0, 1) * Math.min(1, clamp(pace(far, 2.5, 0.12), 0.45, 3.4) / top); stuck(true); return;
    }
    const there = Math.abs(ahead) < 0.7 && sim.speed < 0.25, s = Math.sign(ahead) || 1, left = Math.sign(-(-Math.sin(h) * n[0] - Math.cos(h) * n[2])) || 1; a.wait = there ? (a.wait ?? 0) + DT : 0; a.done = there && this.held && this.fires(true);
    if (there) { if (a.wait > 0.6 && !a.done && this.held || a.wait > 1.5) a.near = false, a.end = null, a.wait = 0, a.tries = (a.tries ?? 0) + 1; return; }
    if (Math.abs(ahead) > 2.5) cmd.face = h + left * s * Math.atan(clamp(off, -14, 14) / 12) * Math.min(1, Math.abs(ahead) / 14); cmd.x = s * clamp(pace(Math.abs(ahead), 1.8, 0.075), 0.16, 2.2) / top; stuck(true);
  }
  /** One step of auto align. h: heading that points the tool at the goal. */
  steer(d, h, forward, throws = 0) { // throws: how far from the goal it can score, for robots that throw from a distance
    const { sim, pilot: a } = this, { cmd } = sim, n = a.goal.n, IN1 = 1 / IN, out = -dot(d, n) * IN1, side = [n[2], -n[0]], lat = (d[0] * side[0] + d[2] * side[1]) * IN1, wrap = v => Math.atan2(Math.sin(v), Math.cos(v)), e = wrap(h - sim.heading), top = sim.top * cmd.limit, calm = !this.arriving && this.t >= this.busy;
    cmd.turn = 0; cmd.robot = false; cmd.slow = false; cmd.face = h;
    const cargo = a.goal.kind || this.pose === 'floor', creep = this.pose === 'floor' ? 0.5 : sim.tank ? clamp(pace(out - Math.max(27, throws + 4), 2, 0.1), 0.45, 2.2) : clamp(pace(out - 27, 3.5, 0.14), 0.5, 3);
    if (a.near && this.held && this.fires(true)) a.stop ??= out; else if (a.stop !== null && !(this.held && out < a.stop)) a.stop = null; const done = a.stop !== null && (out < a.stop - (cargo ? 1.5 : 0.7) || (a.wait = (a.wait ?? 0) + DT) > 0.2); a.done = done; if (a.stop === null) a.wait = 0;
    // it pushes against something and does not get there: back off and try again
    a.still = a.near && !done && calm && sim.speed < 0.05 && this.pose !== 'floor' && this.pose !== 'load' ? (a.still ?? 0) + DT : 0; if (a.still > 0.7 || throws && a.near && !done && a.stop === null && out < throws - 6) a.near = false, a.back = true; if (out > (sim.tank ? 58 : 44)) a.back = false;
    const stand = sim.tank ? (throws ? throws + 32 : 56) + 10 * Math.min(3, a.tries ?? 0) : 50, me = [a.goal.at[0] - d[0] * IN1, a.goal.at[2] - d[2] * IN1], point = [a.goal.at[0] + n[0] * stand, a.goal.at[2] + n[2] * stand], mid = Math.sign(a.goal.at[0]) * 96; // where it lines up
    const around = typeof a.goal.level === 'number' && !a.near && (me[0] - mid) * (point[0] - mid) < 0 && Math.abs(me[1]) > 80 && Math.abs(me[1]) < 158; if (around) point[0] = mid + Math.sign(point[0] - mid) * 16, point[1] = Math.sign(point[1]) * 82; // first past the front of the rocket
    if (sim.tank) {
      const to = [point[0] - me[0], point[1] - me[1]], far = Math.hypot(...to), lined = Math.abs(lat) < Math.max(0.8, (out - 34) * 0.21);
      if (a.near ? !calm && out < Math.max(44, throws + 14) || Math.abs(lat) > 7 || out < Math.max(33, throws + 2) && Math.abs(lat) > 2.8 : calm && lined && !a.back && !around && out > 38 && Math.abs(e) < 0.5) { if (a.near) a.tries = (a.tries ?? 0) + 1; a.near = !a.near; }
      // steers to a point 18 in ahead on the line in front of the goal
      if (a.near) { const w = out > 30 ? h - Math.atan2(clamp(lat, -14, 14), out > 80 ? 40 : 18) : h; cmd.face = w; cmd.x = done ? 0 : creep * clamp(1.25 - Math.abs(wrap(w - sim.heading)) / 0.4, 0, 1) * forward / top; cmd.z = 0; return; }
      if (!a.kick && sim.speed < 0.04 && Math.abs(sim.body.angvel().y) < 0.08 && (far > 5 || Math.abs(e) > 0.1)) a.idle = (a.idle ?? 0) + DT; else if (!a.kick) a.idle = 0; // cannot turn here, for example on the cable protector: roll a little first
      if (a.idle > 0.5) a.idle = 0, a.kick = 0.45, a.way = -(a.way ?? -1); if (a.kick > 0) { a.kick = Math.max(0, a.kick - DT); cmd.face = null; cmd.x = a.way * 0.35; cmd.z = 0; return; }
      if (far < 5) a.back = false; if (far < 5 || lined && out > 44 && !around) { cmd.x = cmd.z = 0; return; } // turns on the spot
      let w = Math.atan2(-to[1], to[0]), s = 1; if (Math.abs(wrap(w - sim.heading)) > Math.PI / 2) w += Math.PI, s = -1; const off = Math.abs(wrap(w - sim.heading)); cmd.face = w; cmd.z = 0; cmd.x = s * clamp(1.25 - off / 0.8, 0, 1) * Math.min(1, clamp(pace(far, 2.5, 0.12), 0.45, 3.4) / top); return;
    }
    if (around) { const to = [point[0] - me[0], point[1] - me[1]], far = Math.hypot(...to), v = Math.min(3.8, far * 0.14 + 0.9) / top; cmd.x = to[0] / far * v; cmd.z = to[1] / far * v; return; }
    if (a.near ? !calm && out < stand - 6 || Math.abs(lat) > 4 || Math.abs(e) > 0.25 : calm && !a.back && Math.abs(lat) < Math.max(1.5, (out - 34) * 0.14) && Math.abs(e) < 0.14 && out < stand + 40) a.near = !a.near;
    let v; if (a.near) v = done ? 0 : creep; else { const gap = out - stand; v = gap > 0 ? Math.min(4, pace(gap + 6)) : calm && !a.back && Math.abs(lat) < 8 && Math.abs(e) < 0.35 ? 0 : Math.max(-3, pace(gap)); }
    const across = clamp(pace(lat), -3.2, 3.2) * (out < stand - 12 && Math.abs(lat) > 12 ? 0.25 : 1); cmd.x = (-n[0] * v + side[0] * across) / top; cmd.z = (-n[2] * v + side[1] * across) / top; const big = Math.hypot(cmd.x, cmd.z); if (big > 1) cmd.x /= big, cmd.z /= big;
  }
  /** Is the panel (or the empty gripper) flat enough against a hatch? 3 in to the side, 4 in away, 20 degrees (3647: 60, from its binder): guesses for the soft wheels and the hook tape. */
  fits(h) {
    const r = this.reach(), p = this.world(r.plate).map((v, i) => v / IN - h.at[i]), out = dot(p, h.n), side = p[0] * -h.n[2] + p[2] * h.n[0], d = rot(this.sim.body.rotation(), r.plateDir), flat = Math.hypot(d[0], d[2]);
    return out > -1.5 && out < 4 && Math.abs(side) < 3 && Math.abs(p[1]) < 3 && -dot(d, h.n) / flat > Math.cos(this.spec.angle * D);
  }
  /** Would the ball go in if it left now? */
  get ready() { return this.fires(false); }
  /** still: as if the robot stood still. */
  fires(still) {
    if (!this.held || !this.poses[this.pose].aim || this.pose === 'load' || this.t < this.busy || this.arriving) return false;
    if (this.held.kind === 'panel') return this.bays.some(b => b.side === this.side && !b.panel && b.level === this.poses[this.pose].aim && this.fits(b));
    const { p, v } = this.launch(still); return lands(this.ports.filter(g => g.side === this.side && g.level === this.poses[this.pose].aim && this.room(g)), p, v);
  }
  get arriving() { return this.rig ? Object.keys(this.j).some(k => Math.abs(this.j[k].to - this.j[k].at) > (this.rig.slides.includes(k) ? 1 : 3)) : ['lift', 'arm', 'wrist', 'turret'].some(k => Math.abs(this.j[k].to - this.j[k].at) > (k === 'lift' ? 1 : 3)); }
  /** Part of the match, and the time that is left of it. */
  get phase() { return this.clock < FLOORS ? { name: 'Sandstorm', left: FLOORS - this.clock } : { name: this.left > 30 ? 'Teleop' : 'End game', left: this.left }; }
  go() { this.running = true; }

  // --- driver
  intake(on) {
    if (this.climbs) on = false; if (on === this.sucking) return; this.sucking = on; if (on) this.parked = false;
    if (on && !this.held) this.setPose(this.hatch ? !this.spec.disc || this.station() ? 'hload' : 'floor' : this.feeds ? 'load' : 'floor');
    else if (!on && !this.held && (this.pose === 'floor' || this.feeds && this.pose === 'load' || this.hatch && this.pose === 'hload' && !this.station())) this.setPose('stow'); else if (!on && this.pose === 'floor') this.setPose('stow');
  }
  /** Both choices stay until the driver changes them, also after scoring and in the next match.
   *  on: hatch panels. The intake then takes panels and no cargo, and the empty robot gets ready by itself at the loading station. feed: the intake takes cargo from the loading station, not from the floor. */
  setMode(on, feed = false) {
    feed = !!feed;    if (this.spec.only) on = this.spec.only === 'panel';
    if (feed !== !!this.feed) { this.feed = feed; if (this.sucking && !this.held && !this.hatch) this.sucking = false; } // the held button starts again in the new place
    if (on === !!this.hatch) return; this.hatch = on; this.parked = false; if (this.held) return; if (on) this.setPose('hload'); else if (this.pose === 'hload') this.setPose('stow');
  }
  /** What a height button does: the same one again puts the arm down. */
  toggle(name) { return this.pose === name || this.held?.kind === 'panel' && this.pose === TWIN[name] ? 'stow' : name; }
  /** A button for a height, for the station or to stow. A stowed arm stays down until the robot leaves the station. */
  choose(name) { if (this.climbs) return; this.parked = name === 'stow'; this.setPose(name); }
  /** Is the own loading station with its panels close? */
  station() { return !!this.closest(this.pins.filter(p => p.side === this.side), 4); }
  shoot() {
    if (this.over || this.climbs) return; if (!this.held) return this.say('Nothing to score');
    if (this.held.kind === 'panel') return this.place(); if (!this.poses[this.pose].out || this.pose === 'load' || this.pose === 'floor' && this.spec.mouth) return this.say('Pick a height first'); if (this.t < this.busy) return;
    const { p, v } = this.launch(); const b = this.held; b.by = this; this.put(b, 'field', p, v); this.held = null; this.gone = this.t; this.back = this.t + 0.4;
  }
  place() {
    if (!this.poses[this.pose].panel) return this.say('Pick a height first'); if (this.t < this.busy) return;
    const p = this.held, bay = this.bays.find(b => !b.panel && this.fits(b)); this.held = null; this.gone = this.t; this.back = this.t + 0.35; if (this.j.jaw) this.j.jaw.to = 0;
    if (bay) { this.hang(p, bay); this.tally(); return; }
    // missed: the panel falls
    const r = this.reach(), at = this.world(r.plate), d = rot(this.sim.body.rotation(), r.plateDir), m = this.moving(at), a = Math.atan2(-d[2], d[0]), b = Math.asin(clamp(d[1], -1, 1)) - Math.PI / 2;
    this.put(p, 'field', at.map((v, i) => v + d[i] * 1.5 * IN), m.map((v, i) => v + d[i] * 0.4)); p.body.setRotation({ x: Math.sin(a / 2) * Math.sin(b / 2), y: Math.sin(a / 2) * Math.cos(b / 2), z: Math.cos(a / 2) * Math.sin(b / 2), w: Math.cos(a / 2) * Math.cos(b / 2) }, true); this.say('Missed the hatch');
  }
  /** The human player puts one cargo into the chute. */
  serve(g, me) {
    this.wait = this.t + 1.5; if (this.f.remote) return; const b = this.free(this.balls) ?? this.balls.find(b => b.where === 'field' && Math.hypot(b.body.translation().x - me.x, b.body.translation().z - me.z) > 4);
    if (b && (this.stock > 0 || !this.match)) { this.f.stocks[g.side]--; b.by = null; this.put(b, 'field', [(g.at[0] + g.n[0] * 7) * IN, 44 * IN, g.at[2] * IN], [g.n[0] * 1, 0, 0]); } else this.say('No cargo at the station');
  }
  say(text) { this.event = { text, t: this.t }; }

  /** Aim, auto align and arm, before the world moves. */
  before() {
    const { sim } = this; if (this.puppet) { if (this.up) this.rise(); return this.move(); }
    if (this.over) sim.drive({ x: 0, z: 0, turn: 0 });
    if (this.up) { this.seen = this.aimed = this.pilot = null; sim.cmd.face = sim.cmd.nudge = null; this.rise(); this.goals(); return this.move(); }
    if (this.climbs && !this.over) return this.line();
    if (this.next && this.t >= this.busy) { const n = this.next; this.next = null; this.setPose(n); } else if (this.back && this.t >= Math.max(this.back, this.busy)) this.setPose('stow');
    if (this.hatch) { const near = this.station(); if (!near) this.parked = false; else if (!this.parked && !this.held && !this.over && !this.next && !this.back && (this.pose === 'stow' || this.pose === 'floor')) this.setPose('hload'); }
    const me = sim.body.translation();
    if (this.pilot && (this.held !== this.pilot.had || this.over || this.pose === 'stow')) this.pilot = null; // scored or picked up: press again for the next one
    if (this.pilot && this.pose !== 'floor' && !this.open(this.pose).includes(this.pilot.goal)) { this.pilot.goal = this.lock(); this.pilot.near = false; if (!this.pilot.goal) this.pilot = null; } // another height
    const p = this.poses[this.pose], spec = this.spec, tu = this.j[this.rig?.turret ?? 'turret'], to = this.pilot && [0, 1, 2].map(i => i === 1 ? 0 : this.pilot.goal.at[i] * IN - [me.x, 0, me.z][i]), aim = this.seen = this.pilot ? { goal: this.pilot.goal, d: to } : this.target(); this.aimed = aim?.goal ?? null; sim.cmd.face = sim.cmd.nudge = null;
    if (spec.turret && p.aim) { // the turret follows the goal, the short way round if its range allows it
      if (aim && (this.autoAim || this.pilot)) { const w = -Math.atan2(aim.d[2], aim.d[0]) - sim.heading, a = [-2, -1, 0, 1, 2].map(n => w / D + n * 360).filter(v => v >= spec.turret[0] && v <= spec.turret[1]); if (!a.length) { const c = Math.cos(w - spec.turret[0] * D) > Math.cos(w - spec.turret[1] * D) ? 0 : 1; a.push(spec.turret[c]); } // a turret with a dead zone stops at its end
        tu.to = a.reduce((x, y) => Math.abs(y - tu.at) < Math.abs(x - tu.at) ? y : x); } else tu.to = 0;
    }
    if (aim && (!spec.turret || this.pilot)) { // the side of the robot that is closer to the goal
      const n = aim.goal.n, way = sim.tank && !this.pilot ? Math.atan2(-aim.d[2], aim.d[0]) : Math.atan2(n[2], -n[0]), sides = this.pose === 'floor' ? [this.rig ? p.ways[0].face : spec.mouth[0] < 0 ? 180 : 0] : spec.turret ? [0, 180] : p.ways ? p.ways.map(w => w.face) : p.face ?? (spec.rear && (p.panel || this.pose === 'hload') ? [180] : spec.face), need = sides.map(f => { const h = way - f * D; return { f, h, e: Math.abs(Math.atan2(Math.sin(h - sim.heading), Math.cos(h - sim.heading))) }; });
      let best = need.reduce((x, y) => y.e < x.e ? y : x); if (need.length > 1) {
        if (sim.tank && this.pilot && this.pilot.side === undefined && Math.abs(Math.cos(best.f * D)) < 0.5) { const own = need.filter(v => Math.abs(Math.cos(v.f * D)) > 0.5), w = p.ways[need.indexOf(best)]; if (own.length && (best.e > 0.4 || Math.abs(-dot(aim.d, n) / IN - w.stand) > 8)) this.pilot.side = need.indexOf(own.reduce((x, y) => y.e < x.e ? y : x)); } // a tank uses its side only if it is already beside the goal
        const now = need[this.flip] ?? need[0]; if (now.e < best.e + 0.35) best = now; if (this.rig && this.pilot) best = need[this.pilot.side ??= need.indexOf(best)]; this.flip = spec.turret ? 0 : need.indexOf(best); if (spec.turret) best = need.reduce((x, y) => y.e < x.e ? y : x); }
      const w = this.rig && !spec.turret && p.ways[this.flip]; if (w?.side) { const a = best.h + best.f * D; aim.d = [aim.d[0] - Math.sin(a) * w.side * IN, 0, aim.d[2] - Math.cos(a) * w.side * IN]; } // the tool is not in the middle of the robot
      if (this.pilot && sim.tank && Math.abs(Math.cos(best.f * D)) < 0.5) this.beside(aim.d, best.h, w.stand);
      else if (this.pilot) this.steer(aim.d, best.h, Math.sign(Math.cos(best.f * D)) || 1, this.held?.kind === 'cargo' && w?.stand > 36 ? w.stand : 0);
      else if (this.autoAim) { sim.cmd.face = best.h; if (!sim.tank) { const a = [n[2], -n[0]], off = aim.d[0] * a[0] + aim.d[2] * a[1], v = clamp(off * 6, -1.5, 1.5); sim.cmd.nudge = [a[0] * v, a[1] * v]; } } // the whole robot turns to the goal without the button. A swerve also moves in front of it
    }
    this.goals(); const up = spec.slowUp; sim.cmd.limit = up ? 1 - (1 - up[2]) * clamp((this.j.lift.at - up[0]) / (up[1] - up[0]), 0, 1) : 1; this.move();
  }

  // --- the climb. up: seconds along the path in climb.js, 0 = the robot drives. dir: 1 = on, -1 = back, 0 = it waits
  /** The climb is on, or the robot lines up for it. */
  get climbs() { return this.up > 0 || !!this.want && !this.spent; }
  /** The driver holds the button for the climb. back: does not hold it, and steers. Then the robot goes back down. */
  setClimb(on, back = false) {
    this.sink = !on && back; if (!on) { this.want = this.spent = false; this.way = null; return; } if (this.want || this.over) return; this.want = true; if (this.up) return;
    const c = this.spec.climb, no = text => { this.spent = true; this.say(text); }, p = this.sim.body.translation(), at = { x: p.x / IN, y: p.y / IN, z: p.z / IN };
    if (!c) return no('This robot has no climber. Park on the HAB'); if (level(at, this.side) >= c.level) return no(`Already on level ${c.level}`); if (this.sim.tank && c.face % 180) return no('This climb needs swerve drive');
    const g = spot(c, this.side, at.z); if (Math.hypot(at.x - g.at[0], at.z - g.at[2]) > 170) return no('Drive to your HAB first'); this.setPose('stow');
  }
  /** Drives in front of the platform by itself. Then the climb starts. */
  line() {
    const { sim, me } = this, c = this.spec.climb, goal = spot(c, this.side, me.z / IN), [nx, , nz] = goal.n, d = [goal.at[0] * IN - me.x, 0, goal.at[2] * IN - me.z], h = Math.atan2(nz, -nx) - c.face * D; if (this.pose !== 'stow' && !this.next) this.setPose('stow'); if (this.next && this.t >= this.busy) { const n = this.next; this.next = null; this.setPose(n); }
    this.seen = this.aimed = null; sim.cmd.nudge = null; sim.cmd.limit = 1; this.goals(); this.pilot = this.way ??= { near: false, stop: null }; this.pilot.goal = goal; this.steer(d, h, Math.sign(Math.cos(c.face * D)) || 1); this.pilot = null; this.move();
    const out = -(d[0] * nx + d[2] * nz) / IN, e = Math.abs(Math.atan2(Math.sin(h - sim.heading), Math.cos(h - sim.heading))); if (out < c.edge + 0.6 && Math.abs(d[2]) < 2.5 * IN && e < 0.08 && !this.arriving && this.t >= this.busy) return this.setUp(0.001);
    this.way.stuck = sim.speed < 0.06 ? (this.way.stuck ?? 0) + DT : 0; if (this.way.stuck > 1) this.blocked('Cannot get to the platform. Is something in the way?');
  }
  blocked(text) { if (!(this.t < this.warned)) { this.warned = this.t + 2; this.say(text); } }
  /** From driving to climbing and back. */
  setUp(v) {
    const was = this.up; this.up = v; if (v > 0 === was > 0) return; const b = this.sim.body, R = this.R; this.sim.rail = v > 0; this.sim.held = null; b.setBodyType(v > 0 ? R.RigidBodyType.KinematicPositionBased : R.RigidBodyType.Dynamic, true); if (v > 0) return;
    this.joints = null; this.dir = 0; b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); this.fork?.setEnabled(false);
  }
  /** One step along the path of the climb. */
  rise() {
    const { sim } = this, c = this.spec.climb, b = sim.body, end = length(c), p = b.translation(), stop = c.hold ? c.steps[c.hold].t : end; if (!this.puppet) this.dir = this.over ? 0 : this.want && !this.spent ? 1 : this.sink ? -1 : 0;
    let t = clamp(this.up + this.dir * DT, 0, end); if (c.hold && this.dir > 0 && this.up < stop && t >= stop) { t = stop; this.spent = true; this.say('On level 3. To lift a partner: it drives on the forks, then climb again'); }
    let to = place(c, this.side, p.z / IN, t); const size = this.spec.size, far = o => (o.me.x / IN - to.x) ** 2 + (o.me.z / IN - to.z) ** 2, was = o => (o.me.x - p.x) ** 2 / IN ** 2 + (o.me.z - p.z) ** 2 / IN ** 2;
    if (this.dir && t < stop && !this.puppet && this.f.robots.some(o => o !== this && Math.abs(o.me.y / IN - to.y) < 6 && far(o) < was(o) - 1e-5 && clash(to, size, { x: o.me.x / IN, z: o.me.z / IN, heading: o.sim.heading }, o.spec.size))) { t = this.up; this.dir = 0; to = place(c, this.side, p.z / IN, t); this.blocked('Another robot is in the way'); }
    if (t <= 0) return this.setUp(0); if (t >= end && !c.hang) { this.setUp(0); this.spent = true; this.say(`On level ${c.level}`); return; } if (t >= end && this.up < end) this.say(c.hold ? 'Partner is up' : `Hangs on level ${c.level}`); this.up = t; this.joints = to.to;
    // the body goes to its place on the path. It never jumps, also when the network corrects it
    const most = 1.3 * DT, go = [to.x * IN - p.x, to.y * IN - p.y, to.z * IN - p.z].map(v => clamp(v, -most, most)), a = to.heading / 2, s = Math.sin(to.tilt / 2), n = Math.cos(to.tilt / 2), lean = -to.k * s, yaw = [Math.sin(a), Math.cos(a)], want = [-lean * yaw[0] * 0, 0, 0, 0];
    // first the heading, then nose up about the axis across the way up: way x up = (0, 0, k)
    want[0] = -to.k * s * yaw[0]; want[1] = n * yaw[0]; want[2] = to.k * s * yaw[1]; want[3] = n * yaw[1]; const q = b.rotation(), sign = q.x * want[0] + q.y * want[1] + q.z * want[2] + q.w * want[3] < 0 ? -1 : 1, mix = [q.x, q.y, q.z, q.w].map((v, i) => v + (want[i] * sign - v) * 0.06), l = Math.hypot(...mix);
    b.setNextKinematicTranslation({ x: p.x + go[0], y: p.y + go[1], z: p.z + go[2] }); b.setNextKinematicRotation({ x: mix[0] / l, y: mix[1] / l, z: mix[2] / l, w: mix[3] / l });
    if (this.fork) { const on = t >= stop - 0.05, k = c.deck, at = rot(q, [(k.x[0] + k.x[1]) / 2 * IN, (k.y - this.joints[k.joint]) * IN - 0.5 * IN, 0]), w = { x: p.x + at[0], y: p.y + at[1], z: p.z + at[2] }; if (on !== this.fork.isEnabled()) { this.fork.setEnabled(on); this.fork.setTranslation(w, true); } if (on) { this.fork.setNextKinematicTranslation(w); this.fork.setNextKinematicRotation(q); if (t > stop + 0.01) this.carry(w); } }
  }
  /** The forks reach under the frame of a partner and hold it: it goes up with them and does not slide. w: middle of the forks. */
  carry(w) {
    const top = w.y + (0.5 - ROBOT.low) * IN, d = this.spec.climb.deck, half = (d.x[1] - d.x[0]) / 2; for (const o of this.f.robots) {
      const p = o.me, b = o.sim.body; if (o === this || o.up || Math.abs(p.x - w.x) > half * IN || Math.abs(p.z - w.z) > 9 * IN || p.y - top > 0.15 * IN || top - p.y > 3 * IN || !o.sim.upright) continue;
      const q = b.rotation(), up = rot(q, [0, 1, 0]), v = b.linvel(), a = b.angvel(); b.setLinvel({ x: v.x * 0.8, y: clamp((top - p.y) / DT / 4, -0.4, 0.4) + G * DT, z: v.z * 0.8 }, true); b.setAngvel({ x: -up[2] * 6, y: a.y * 0.8, z: up[0] * 6 }, true);
    }
  }
  /** The level that the robot has now, and its points. A robot has to leave its HAB once in a match (manual 5.3). */
  rank() {
    const c = this.spec.climb, p = this.me, at = { x: p.x / IN, y: p.y / IN, z: p.z / IN }, d = HALF_L + (this.side === 'blue' ? at.x : -at.x); if (d > 112) this.out = true;
    this.level = this.up ? c.hang && this.up >= (c.hold ? c.steps[c.hold - 1].t : length(c) - 0.05) ? c.level : 1 : this.sim.upright ? level(at, this.side) : 0;
    this.hab = (this.match ? this.out && this.left <= 30 : this.out || this.level > 1) ? HAB[this.level] : 0;
  }
  /** The joints go to their goals. */
  move() {
    const { spec, sim } = this, p = this.poses[this.pose]; let goal = null; if (this.rig?.rules.length) { const at = {}, to = {}; for (const k in this.j) at[k] = this.j[k].at, to[k] = this.j[k].to; goal = allowed(this.rig, at, to); }
    for (const k in this.j) {
      const j = this.j[k], [most, acc, lo, hi] = spec.joints[k], e = clamp(goal ? goal[k] : j.to, lo, hi) - j.at, want = Math.sign(e) * Math.min(most, Math.sqrt(2 * acc * 0.8 * Math.abs(e)));
      j.v += clamp(want - j.v, -acc * DT, acc * DT); const move = j.v * DT; if (Math.abs(e) < 0.02 && Math.abs(j.v) < 2 * acc * DT) j.at += e, j.v = 0; else j.at += move;
    }
    if (this.up && this.joints) for (const k in this.j) if (k in this.joints) Object.assign(this.j[k], { at: this.joints[k], to: this.joints[k], v: 0 });
    // the box that keeps the arm and what it holds out of the field
    if (this.rig) {
      const r = this.now = this.reach(), plate = this.held ? this.held.kind === 'panel' : this.pose === 'hload', on = !!p.aim && (!!this.held || plate); if (this.tool.isEnabled() !== on) this.tool.setEnabled(on); if (!on) return;
      const [at, dir] = plate ? [r.plate, r.plateDir] : [r.hold, r.dir], mid = (this.held ? plate ? 0.3 : 5.5 : -1) - 4, yaw = Math.atan2(-dir[2], dir[0]) / 2, up = Math.asin(clamp(dir[1], -1, 1)) / 2, ct = Math.cos(yaw), st = Math.sin(yaw), cz = Math.cos(up), sz = Math.sin(up);
      this.tool.setHalfExtents({ x: 4 * IN, y: 3 * IN, z: (plate ? this.held ? 7.5 : 3 : 6.5) * IN }); this.tool.setTranslationWrtParent(xyz(at.map((v, i) => v + dir[i] * mid * IN))); this.tool.setRotationWrtParent({ x: st * sz, y: st * cz, z: ct * sz, w: ct * cz }); return;
    }
    if (!this.tool.isEnabled()) this.tool.setEnabled(true);
    const plate = this.held?.kind === 'panel', r = this.now = this.reach(), open = this.j.jaw.at > 0.5, [d, side] = plate || open ? spec.panel : spec.hold, tip = spec.turret ? (plate ? 15.2 : this.held ? 19.5 : open ? 15 : 17) : !p.aim || spec.rear && open ? 6 : plate ? d + 0.3 : open ? d - 1 : this.held ? d + spec.reachIn : d - 8;
    const lean = spec.rear || spec.turret || !(plate || open) ? r.tilt : r.panelTilt, c0 = Math.cos(lean), s0 = Math.sin(lean), mid = r.at(r.wx + tip / 2 * c0 - side * s0, r.wy + tip / 2 * s0 + side * c0), ct = Math.cos(r.turn / 2), st = Math.sin(r.turn / 2), cz = Math.cos(lean / 2), sz = Math.sin(lean / 2);
    this.tool.setHalfExtents({ x: tip / 2 * IN, y: 3 * IN, z: (plate ? 7.5 : open ? 3 : 6.5) * IN }); this.tool.setTranslationWrtParent(xyz(mid)); this.tool.setRotationWrtParent({ x: st * sz, y: st * cz, z: ct * sz, w: ct * cz });
  }
  /** Takes a game piece from the floor or from the station. */
  grab() {
    const { sim, spec, now: r } = this, me = this.me;
    // rollers. A robot with its own floor intake takes cargo there, and hands it to the arm
    if (!this.held && !this.over && (this.sucking && this.pose === 'floor' || this.pose === 'load') && !(this.gone !== null && this.t - this.gone < 0.5)) {
      const q = sim.body.rotation(), back = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, o = arr(sim.body.translation()), c = Math.cos(r.turn), s = Math.sin(r.turn), local = b => rot(back, arr(b.body.translation()).map((v, i) => v - o[i])).map(v => v / IN);
      if (this.rig) return this.gather(local);
      const own = this.pose === 'floor' ? spec.mouth : spec.chute, got = b => { this.take(b); this.busy = this.t + (own ? spec.handoff ?? 0 : 0); this.back = this.t + 0.1; };
      if (!this.hatch || this.pose === 'load') for (const b of this.balls) {
        if (b.where !== 'field') continue;
        const l = local(b); if (own) { if (Math.abs(l[0] - own[0]) < 6.5 && Math.abs(l[1] - own[1]) < 6.5 && Math.abs(l[2]) < 9) { got(b); break; } continue; }
        const x = l[0] * c - l[2] * s - r.wx, z = l[0] * s + l[2] * c, y = l[1] - r.wy, a = x * Math.cos(r.tilt) + y * Math.sin(r.tilt) - spec.hold[0], u = -x * Math.sin(r.tilt) + y * Math.cos(r.tilt) - spec.hold[1];
        if (a > -8 && a < 6.5 && Math.abs(u) < 6.5 && Math.abs(z) < 8.5) { got(b); break; }
      }
      if (spec.disc && this.hatch && this.pose === 'floor' && !this.held) for (const b of this.panels) { // panels that lie on the carpet
        if (b.where !== 'field') continue; const l = local(b); if (Math.abs(l[0] - spec.disc[0]) < 7 && l[1] < 3 && Math.abs(l[2]) < 7) { this.take(b); this.busy = this.t + 0.5; this.back = this.t + 0.1; break; }
      }
      if (this.pose === 'floor' && !this.hatch && !this.poses.load) this.roll(me);
    }
  }
  /** A ported robot takes what lies in front of the tool. local(b): place of a piece in robot axes, inches. */
  gather(local) {
    const { rig, now: r } = this, floor = this.pose === 'floor', t = floor ? r.low : { p: r.hold.map(v => v / IN), d: r.dir }, piece = floor ? rig.tools.floor.piece : 'cargo', wide = (floor && rig.tools.floor.wide) || 8.5; if (piece === 'cargo' && this.hatch) return;
    const got = b => { this.take(b); this.busy = this.t + (floor && this.poses.feed ? rig.feed : 0); this.back = this.t + 0.1; };
    const flat = Math.hypot(t.d[0], t.d[2]), side = flat > 0.1 ? [-t.d[2] / flat, 0, t.d[0] / flat] : [0, 0, 1], up = [side[1] * t.d[2] - side[2] * t.d[1], side[2] * t.d[0] - side[0] * t.d[2], side[0] * t.d[1] - side[1] * t.d[0]];
    for (const b of piece === 'cargo' ? this.balls : this.panels) {
      if (b.where !== 'field') continue; const l = local(b).map((v, i) => v - t.p[i]);
      if (piece === 'panel') { if (Math.abs(l[0]) < 7 && Math.abs(l[2]) < 7 && l[1] + t.p[1] < 3) return got(b); continue; } // it lies on the carpet
      const a = dot(l, t.d); if (a > -8 && a < (floor ? 6.5 : 12) && Math.abs(dot(l, up)) < (floor ? 6.5 : 8.5) && Math.abs(dot(l, side)) < wide) return got(b);
    }
    if (floor && piece === 'cargo' && !this.poses.load) this.roll(this.me);
  }
  /** The human player rolls cargo out for a robot that waits on the floor in front of the chute. */
  roll(me) {
    if (this.held || this.t <= this.wait) return;
    for (const g of CHUTES) {
      if (g.side !== this.side || Math.abs(me.z / IN - g.at[2]) > 25 || Math.abs(me.x / IN - g.at[0]) > 90 || this.balls.some(b => b.where === 'field' && Math.hypot(b.body.translation().x - g.at[0] * IN, b.body.translation().z - g.at[2] * IN) < 0.95)) continue;
      this.serve(g, me);
    }
  }
  /** The human player gives cargo. */
  ask() {
    const { spec, now: r, me, seen: aim } = this;
    // the human player drops a ball when the empty intake waits in front of the chute
    if (this.pose === 'load' && !this.held && !this.over && !this.arriving && this.t > this.wait && aim) {
      const h = this.world(spec.chute ? [spec.chute[0] * IN, spec.chute[1] * IN, 0] : r.hold).map(v => v / IN), g = aim.goal, out = dot(h.map((v, i) => v - g.at[i]), g.n);
      if (out < 20 && Math.abs(h[2] - g.at[2]) < 6) {
        this.serve(g, me);
      }
    }
  }
}
for (const k of ['balls', 'panels', 'bays', 'ports', 'pins', 't', 'clock', 'running', 'match', 'over', 'score']) Object.defineProperty(Game.prototype, k, { get() { return this.f[k]; }, set(v) { this.f[k] = v; } });
