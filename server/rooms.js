// Games with a code: who is in, the waiting room, and the match itself. The server runs the real match.
import { randomInt, randomUUID } from 'node:crypto';
import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, makeWorld } from '../src/drive.js';
import { Field, Game, cleanSetup } from '#game/game.js';
import { robotById } from '#game/robots.js';
import { IN } from '#game/field.js';
import { fits, clash, home, SPARE } from '../src/room.js';
import { SUB, RATE, SHARE, COUNTDOWN, REST, cleanInput, cleanName, cleanPlayer, packPieces, packRobot, steer } from '../src/net.js';

export { GAME } from '#game/ui.js';
export const ready = RAPIER.init();
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', SEATS = [2, 1, 3], WAIT = 30000; // no I, L, O. A lost player keeps the seat for 30 s
export class Rooms {
  /** most: games at the same time, people: all players in all games, because every robot costs computer time. others: the rooms of the other games on this server, they share the limits. */
  constructor({ most = 6, people = 36, others = () => [] } = {}) { this.list = new Map(); this.most = most; this.people = people; this.others = others; }
  get players() { return [...this.list.values()].reduce((n, r) => n + r.players.length, 0); }
  /** A new player. d: name, robot and so on; code: the game to join, or nothing for a new one. */
  enter(ws, d) {
    const again = typeof d.token === 'string' && [...this.list.values()].find(r => r.players.some(p => p.token === d.token)); if (again) return again.back(ws, d.token);
    const all = [this, ...this.others()]; if (all.reduce((n, r) => n + r.players, 0) >= this.people) return tell(ws, { k: 'err', text: `The server is full with ${this.people} players. Try again later`, out: true });
    const code = String(d.code ?? '').toUpperCase().trim(); let room;
    if (code) { room = this.list.get(code); if (!room) return tell(ws, { k: 'err', text: `There is no game with the code ${code.replace(/[^A-Z0-9]/g, '').slice(0, 6)}`, out: true }); }
    else { if (all.reduce((n, r) => n + r.list.size, 0) >= this.most) return tell(ws, { k: 'err', text: 'All games on the server are in use. Try again later', out: true }); let c; do c = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (this.list.has(c)); room = new Room(c, d, () => this.list.delete(c)); this.list.set(c, room); }
    return room.join(ws, d);
  }
  tick(now) { for (const r of this.list.values()) r.run(now); }
}
const tell = (ws, m) => { ws?.send(JSON.stringify(m)); return null; };

class Room {
  constructor(code, d, close) { this.code = code; this.players = []; this.host = null; this.f = null; this.close = close; this.setup = cleanSetup(d.setup); this.clock = d.clock !== false; }
  seat(side, station) { return !this.players.some(p => p.side === side && p.station === station); }
  join(ws, d) {
    const n = s => this.players.filter(p => p.side === s).length, first = n('blue') <= n('red') ? 'blue' : 'red', wish = ['blue', 'red'].includes(d.side) ? d.side : null, sides = this.players.length ? [first, first === 'blue' ? 'red' : 'blue'] : [wish ?? 'blue'], seat = sides.flatMap(side => [...(this.players.length || ![1, 2, 3].includes(d.station) ? [] : [d.station]), ...SEATS].map(station => ({ side, station }))).find(s => this.seat(s.side, s.station));
    if (!seat) return tell(ws, { k: 'err', text: 'This game is full: 6 players', out: true });
    const id = [0, 1, 2, 3, 4, 5].find(i => !this.players.some(p => p.id === i)), p = { id, token: randomUUID(), name: cleanName(d.name), ...cleanPlayer(d), ...seat, ws, left: 0, g: null, queue: [], last: REST, newest: 0, late: 0, best: null, full: true }; this.players.push(p); this.host ??= p; this.news(); return this.link(p);
  }
  back(ws, token) { const p = this.players.find(p => p.token === token); p.ws?.close(); p.ws = ws; p.left = 0; p.full = true; p.queue = []; this.news(); if (this.f) tell(ws, this.go(p)); return this.link(p); }
  /** What this player can do. */
  link(p) { const { ws } = p; return { hear: m => { if (p.ws === ws) this.hear(p, m); }, gone: () => { if (p.ws === ws) { p.ws = null; p.left = Date.now(); this.news(); } } }; }
  hear(p, m) {
    if (Array.isArray(m)) { const i = cleanInput(m); if (i && p.g && i[0] < this.tick + 240 && p.queue.length < 240) { p.queue.push(i); p.newest = Math.max(p.newest, i[0]); } return; }
    const boss = p === this.host;
    if (m.k === 'ping') return tell(p.ws, { k: 'pong', t: m.t });
    if (m.k === 'me') { const old = p.robot, c = cleanPlayer(m); if (p.g && c.robot !== old) return; Object.assign(p, c); if (m.name) p.name = cleanName(m.name); if (p.g) p.g.sim.configure(p.set); return this.news(); }
    if (m.k === 'seat' && ['blue', 'red'].includes(m.side) && [1, 2, 3].includes(m.station) && !p.g && this.seat(m.side, m.station)) { p.side = m.side; p.station = m.station; p.spot = null; return this.news(); }
    if (m.k === 'move' && boss && ['blue', 'red'].includes(m.side) && [1, 2, 3].includes(m.station)) { // the host puts a player on another seat. If somebody sits there, the two trade places
      const a = this.players.find(o => o.id === m.id), b = this.players.find(o => o.side === m.side && o.station === m.station); if (!a || a === b || a.g || b?.g) return;
      if (b) Object.assign(b, { side: a.side, station: a.station, spot: null }); Object.assign(a, { side: m.side, station: m.station, spot: null }); return this.news();
    }
    if (m.k === 'setup' && ['blue', 'red'].includes(m.side) && (boss || p.side === m.side) && !this.f) { this.setup = cleanSetup({ ...this.setup, [m.side]: m.value }); return this.news(); } // every alliance sets up its own side
    if (m.k === 'clock' && boss && !this.f) { this.clock = m.on !== false; return this.news(); }
    if (m.k === 'start' && boss) return this.start(); if (m.k === 'lobby' && boss) { this.stop(); return this.news(); }
    if (m.k === 'drop' && this.f && !p.g) { if (!this.add(p)) return tell(p.ws, { k: 'err', text: 'No free starting spot right now. Try again in a moment' }); p.full = true; tell(p.ws, this.go(p)); return this.news(); }
    if (m.k === 'out') { this.out(p); return this.news(); } if (m.k === 'leave') return this.leave(p);
  }
  news() {
    const players = this.players.map(p => ({ id: p.id, name: p.name, side: p.side, station: p.station, robot: p.robot, set: p.set, spot: p.spot, here: !!p.ws, plays: !!p.g, best: p.best }));
    for (const p of this.players) tell(p.ws, { k: 'room', code: this.code, you: p.id, token: p.token, host: this.host?.id, playing: !!this.f, setup: this.setup, clock: this.clock, players });
  }
  leave(p) { this.out(p); this.players = this.players.filter(o => o !== p); const ws = p.ws; p.ws = null; ws?.close(); if (this.host === p) this.host = this.players.find(o => o.ws) ?? this.players[0] ?? null; if (!this.players.length) { this.stop(); return this.close(); } this.news(); }

  // --- the match
  start() {
    this.stop(); this.num = (this.num ?? 0) + 1; this.world = makeWorld(RAPIER); this.f = new Field(RAPIER, this.world); this.f.setup = { ...this.setup }; this.sent = []; this.tick = 0; this.first = COUNTDOWN; this.began = this.time ?? performance.now(); this.world.step(); // one step, so that the rays find the field
    for (const p of this.players) { p.best = null; if (p.ws) this.add(p, false); } this.f.newField(this.clock); this.f.running = false; this.hello(); this.news();
  }
  stop() { for (const p of this.players) if (p.g) { p.best = p.g.points + p.g.hab; p.g = null; } if (this.f) { this.f = null; this.world.free(); this.world = null; } }
  ground = (x, z) => { const h = this.world.castRay(new RAPIER.Ray({ x: x * IN, y: 3, z: z * IN }, { x: 0, y: -1, z: 0 }), 4, true, undefined, 0x00010001); return h ? (3 - h.timeOfImpact) / IN : 0; };
  add(p, load = true) {
    const spec = robotById(p.robot), others = this.f.robots.map(g => { const t = g.me; return { x: t.x / IN, z: t.z / IN, heading: g.sim.heading, size: g.spec.size }; });
    const all = [p.spot, ...[p.station, 2, 1, 3].map(n => home(n, p.side)), ...SPARE]; let at = null; for (const s of all) { const f = s && fits(s, p.side, spec.size, this.ground); if (f && !others.some(o => clash(f, spec.size, o, o.size))) { at = f; break; } } if (!at) return false;
    const g = p.g = new Game(new DriveSim(RAPIER, p.set, spec, this.world), p.side, this.f, p.id); g.start.hold = p.hold; g.sim.reset(at.x * IN, at.z * IN, at.heading, at.y * IN + 0.002); p.queue = []; p.last = REST; p.newest = 0; p.late = this.tick; if (load) g.load(); return true;
  }
  out(p) { if (p.g) { p.best = p.g.points + p.g.hab; this.f.remove(p.g); p.g = null; } }
  go(p) { return { k: 'go', num: this.num, first: this.first, match: this.f.match, plays: !!p.g }; }
  /** Tells everybody that the match, or the list of its robots, is new. */
  hello() { for (const p of this.players) { p.full = true; tell(p.ws, this.go(p)); } this.share(); }
  run(now) {
    this.time = now;     for (const p of [...this.players]) if (!p.ws && p.left && Date.now() - p.left > WAIT) this.leave(p); if (!this.f) return;
    const due = Math.floor((now - this.began) / 1000 * RATE); if (due - this.tick > 12) this.began = now - (this.tick + 1) / RATE * 1000; // the computer was away: do not rush
    for (let n = 0; this.f && this.tick < due && n < 6; n++) this.step();
  }
  step() {
    const { f } = this, t = ++this.tick, going = t >= this.first; f.clock = Math.max(0, (t - this.first) / RATE);
    for (const p of this.players) {
      if (!p.g) continue; const pressed = []; p.queue.sort((a, b) => a[0] - b[0]); while (p.queue.length && p.queue[0][0] <= t) { p.last = p.queue.shift(); pressed.push(...p.last.slice(5)); p.last = p.last.slice(0, 5); p.late = t; }
      if (t - p.late > RATE / 2) p.last = [0, 0, 0, 0, p.last[4] & 1432]; steer(p.g, going ? [...p.last, ...pressed] : REST);
    }
    for (let i = 0; i < SUB; i++) f.step(); if (t % SHARE === 0) this.share();
  }
  share() {
    const { f } = this, r = f.robots.map(packRobot), some = this.players.some(p => p.ws && !p.full), n = f.extra(); const news = packPieces(f, this.sent, false), text = some ? JSON.stringify({ t: this.tick, r, n, p: news }).slice(1) : ''; let all = null;
    for (const p of this.players) {
      if (!p.ws) continue; if (p.ws.waiting > 48000) { p.full = true; continue; } // his network cannot keep up: skip, and send everything later
      if (p.full) { all ??= JSON.stringify({ t: this.tick, r, n, f: 1, p: packPieces(f, this.sent, true) }).slice(1); p.full = false; p.ws.send('{"k":"s",' + all); } else p.ws.send(`{"k":"s","m":${p.g ? p.newest - this.tick : null},${text}`);
    }
  }
}
