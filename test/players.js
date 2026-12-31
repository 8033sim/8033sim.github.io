// Pretend players for the network tests: each has its own world, like a browser, and a slow line to the server. Time is pretend too, so it runs fast.
import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, normal } from '../src/drive.js'; import { Game } from '../src/game.js'; import { robotById } from '../src/robots.js'; import { Mirror } from '../src/mirror.js'; import { IN } from '../src/field.js'; import { Rooms, ready } from '../server/rooms.js';
await ready;
export class Line { // delay in ms, jitter in ms. In order, as in TCP. hold: until when nothing comes through
  constructor(delay, jitter, rnd) { Object.assign(this, { delay, jitter, rnd, q: [], last: 0, hold: 0 }); }
  put(now, m) { this.last = Math.max(this.last, this.hold, now + this.delay + this.rnd() * this.jitter); this.q.push([this.last, m]); }
  get(now) { const out = []; while (this.q.length && this.q[0][0] <= now) out.push(this.q.shift()[1]); return out; }
}
export class Party {
  constructor(seed = 1) { this.rooms = new Rooms(); this.now = 1000; this.bots = []; let r = seed * 7919 + 1; this.rnd = () => (r = r * 48271 % 2147483647) / 2147483647; }
  add(robot, { code, delay = 30, jitter = 10, set = {}, hold = 'panel', fps = 60, ...more } = {}) { const b = new Bot(this, robot, delay, jitter, set, hold, code, fps, more); this.bots.push(b); return b; }
  get room() { return [...this.rooms.list.values()][0]; }
  /** Runs for s seconds. each(bot, t): gives the input of a player. */
  run(s, each = () => ({}), watch = () => {}) { const end = this.now + s * 1000; while (this.now < end) { this.now += 4; this.rooms.tick(this.now); for (const b of this.bots) b.frame(each); watch(); } }
}
export class Bot {
  constructor(party, robot, delay, jitter, set, hold, code, fps, more) {
    this.party = party; this.spec = robotById(robot); this.set = { ...normal(this.spec), ...set }; this.up = new Line(delay, jitter, party.rnd); this.down = new Line(delay, jitter, party.rnd); this.fps = fps; this.next = party.now + party.rnd() * 16; this.before = this.next; this.bytes = 0; this.errors = [];
    this.sim = new DriveSim(RAPIER, this.set, this.spec); this.game = new Game(this.sim); this.connect({ k: 'hello', name: robot, robot, set: this.set, hold, code, ...more });
  }
  connect(hello) { const ws = this.ws = { waiting: 0, send: t => { if (this.ws === ws) { this.bytes += t.length; this.down.put(this.party.now, t); } }, close: () => {} }; this.link = null; this.up.put(this.party.now, JSON.stringify(hello)); }
  cut() { this.link?.gone(); this.ws = null; this.link = null; this.down.q = []; this.up.q = []; }
  say(m) { this.up.put(this.party.now, JSON.stringify(m)); }
  heard(m) {
    if (m.k === 'room') { this.room = m; this.me = m.players.find(p => p.id === m.you); this.game.id = m.you; this.game.side = this.me.side; } if (m.k === 'err') this.errors.push(m.text);
    if (m.k === 'go') { if (!m.plays) { this.mirror = null; return; } if (this.mirror?.num === m.num) return; if (this.mirror) this.mirror.end(); this.game.newField(m.match); this.mirror = new Mirror(this.game.f, this.game, { send: i => this.say(i), puppet: id => { const p = this.room.players.find(p => p.id === id); return p ? new Game(new DriveSim(RAPIER, p.set, robotById(p.robot), this.sim.world), p.side, this.game.f, id) : null; } }); this.mirror.start = m.first; this.mirror.num = m.num; }
    if (m.k === 's') this.mirror?.take(m, this.up.delay / 1000);
  }
  frame(each) {
    const { now } = this.party; for (const t of this.up.get(now)) { const m = JSON.parse(t); if (m.k === 'hello') { this.link = this.party.rooms.enter(this.ws, m); } else this.link?.hear(m); } for (const t of this.down.get(now)) this.heard(JSON.parse(t));
    if (now < this.next || this.away) return; const dt = (now - this.before) / 1000; this.before = now; this.next += 1000 / this.fps; if (this.next < now) this.next = now + 1000 / this.fps; const i = each(this, now / 1000) ?? {}; for (const p of i.press ?? []) this.mirror?.press(p); this.mirror?.run(Math.min(0.25, dt), { x: 0, z: 0, turn: 0, gear: true, auto: true, ...i });
  }
}
const next = g => { const l = ['h1', 'h2', 'h3'].filter(k => g.poses[k]); return l[g.count % l.length]; }; // the next height: the hatch before is closed
/** Drives like a player: to the rocket or the station on its own half of the field, then auto align, then shoots. */
export const player = () => { let had, near = false, free = 0; return (b, t) => {
  const g = b.game, k = g.side === 'blue' ? -1 : 1, s = g.id < 2 ? 1 : -1; if (!b.mirror?.going || t < free) return {}; if (g.held !== had) { had = g.held; near = false; free = t + 0.4; return {}; }
  const to = g.held ? [k * 160 * IN, s * 92 * IN] : [k * 262 * IN, s * 118 * IN], d = [to[0] - g.me.x, to[1] - g.me.z], far = Math.hypot(...d); if (!near) { if (far < 0.5) { near = true; return { press: [g.held ? g.held.kind === 'panel' ? next(g) : 'r1' : g.poses.hload ? 'hload' : 'load'] }; } const v = Math.min(1, far * 0.8);
    if (g.sim.tank) { const w = Math.atan2(-d[1], d[0]), e = Math.atan2(Math.sin(w - g.sim.heading), Math.cos(w - g.sim.heading)), back = Math.abs(e) > Math.PI / 2, a = back ? Math.atan2(Math.sin(e + Math.PI), Math.cos(e + Math.PI)) : e; return { x: (back ? -v : v) * (Math.abs(a) < 0.4 ? 1 : 0), turn: Math.max(-1, Math.min(1, a * 0.7)) }; } return { x: d[0] / far * v, z: d[1] / far * v }; }
  if (g.held && g.pilot?.done && g.ready) { free = t + 0.3; return { press: ['!'] }; } return { align: k * s > 0 ? 'left' : 'right' };
}; };
