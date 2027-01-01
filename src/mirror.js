// The match in the browser of one player. The own robot moves at once, without waiting for the server: the browser runs the same physics a little ahead of it.
// The server's answer comes for a moment that has passed, so it is compared with what this browser had at that moment, and only the difference is corrected.
import { DT } from './drive.js';
import { SUB, RATE, SHARE, packInput, readRobot, steer, REST } from './net.js';

const KEEP = 160, TICK = 1 / RATE, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = q => [-q[0], -q[1], -q[2], q[3]], unit = q => { const n = Math.hypot(...q) || 1; return q.map(v => v / n); }, a3 = v => [v.x, v.y, v.z], a4 = q => [q.x, q.y, q.z, q.w], o3 = v => ({ x: v[0], y: v[1], z: v[2] }), o4 = q => ({ x: q[0], y: q[1], z: q[2], w: q[3] });
const plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), minus = (a, b) => a.map((v, i) => v - b[i]), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Small errors go away over a few messages. Against a wall or a ball a full correction would bounce back and forth. */
const joints = (g, s, f) => { const l = Object.values(g.j); if (l.length === s.to.length) l.forEach((j, i) => f(j, s.to[i], s.at[i])); };
const soft = far => clamp((far - 0.04) / 0.16, 0.25, 1), share = (q, k) => { if (q[3] < 0) q = q.map(v => -v); return unit([q[0] * k, q[1] * k, q[2] * k, 1 - (1 - q[3]) * k]); };

export class Mirror {
  /** field: with the own robot in it. send(input): to the server. puppet(id): makes the robot of another player. */
  constructor(field, me, { send, puppet, gone = () => {} }) {
    this.f = field; this.me = me; this.send = send; this.puppet = puppet; this.gone = gone; field.remote = true; const n = field.all.length;
    this.hist = new Array(KEEP); this.tick = 0; this.sub = 0; this.bank = 0; this.rate = 1; this.start = 0; this.synced = false; this.pressed = []; this.margins = []; this.codes = new Int32Array(n).fill(-1); this.where = new Array(n); this.miss = new Uint8Array(n); this.poseMiss = 0; this.flipMiss = 0;
    this.off = new Float32Array(n * 3); this.stats = { fixes: 0, worst: 0, jumps: 0, error: 0, wrong: 0 };
  }
  get going() { return this.tick >= this.start; }
  press(what) { if (this.going && !this.f.over && this.pressed.length < 6) this.pressed.push(what); }

  // --- time
  /** Runs the match for dt seconds. before(): called just before the last step, to draw between two steps. */
  run(dt, input, before) {
    if (!this.synced) return 0; for (const g of this.f.robots) this.calm(g, dt); const k = Math.exp(-dt * 12); for (let i = 0; i < this.off.length; i++) this.off[i] *= k;
    this.bank += dt * this.rate; if (this.bank > 0.12) this.bank = 0.12;
    while (this.bank >= DT) {
      if (this.sub === 0) { this.tick++; const i = this.going ? packInput(this.tick, input, this.pressed.splice(0)) : [this.tick, ...REST.slice(1)]; this.f.clock = Math.max(0, (this.tick - this.start) * TICK); this.f.running = false; this.send(i); steer(this.me, i); }
      if (this.bank < 2 * DT) before?.(); this.f.step(); this.bank -= DT; if (++this.sub === SUB) { this.sub = 0; this.record(); }
    }
    return this.bank / DT;
  }
  calm(g, dt) { if (!g.off) return; const k = Math.exp(-dt * 12); g.off.p = g.off.p.map(v => v * k); const q = g.off.q; g.off.q = unit([q[0] * k, q[1] * k, q[2] * k, 1 - (1 - q[3]) * k]); }
  /** The browser has to be just so far ahead of the server that every input comes in time. margin: how many ticks early the last one was.
   *  A line that stalls for a moment (Wi-Fi) must not move the clock: a jump needs most of the last second to be off, the rest is done by going a little faster or slower. */
  pace(margin) {
    const m = this.margins; if (this.hush > 0) { this.hush--; m.length = 0; return; } m.push(margin); if (m.length > 60) m.shift(); if (m.length < 6) return;
    const at = (l, k) => [...l].sort((a, b) => a - b)[Math.floor(k * (l.length - 1))], e = 2 - at(m, 0.12), off = 4 - at(m.slice(-24), 0.5);
    if (m.length >= 20 && (off > 8 || off < -14)) { this.tick += off; this.rate = 1; m.length = 0; this.hush = 14; this.stats.jumps++; return; } this.rate = 1 + clamp(e * 0.008, -0.03, 0.05);
  }
  record() {
    const { f } = this, n = f.all.length, h = this.hist[this.tick % KEEP] ??= { code: new Int16Array(n), pos: new Float32Array(n * 6), r: {} }; h.tick = this.tick; h.t = f.t; h.r = {};
    for (const g of f.robots) { const b = g.sim.body; h.r[g.id] = { p: a3(b.translation()), q: a4(b.rotation()), v: a3(b.linvel()), w: a3(b.angvel()), held: g.sim.held, pose: g.pose, flip: g.flip, up: g.up }; }
    f.all.forEach((b, i) => { const c = h.code[i] = f.code(b); if (c === 1) { const p = b.body.translation(), v = b.body.linvel(), o = i * 6; h.pos[o] = p.x; h.pos[o + 1] = p.y; h.pos[o + 2] = p.z; h.pos[o + 3] = v.x; h.pos[o + 4] = v.y; h.pos[o + 5] = v.z; } });
  }

  // --- the server's answer
  take(msg, lag = 0.05) {
    const { f } = this, T = msg.t; for (const e of msg.p) { this.codes[e[0]] = e[1]; if (e.length > 2) this.where[e[0]] = { p: e.slice(2, 5).map(v => v / 1e4), v: e.slice(5, 8).map(v => v / 1e3), q: e.length > 8 ? e.slice(8, 12).map(v => v / 1e4) : null }; }
    if (this.codes.includes(-1)) return; if (msg.n) f.setExtra(msg.n);
    const robots = msg.r.map(readRobot), here = new Set(robots.map(r => r.id)); for (const g of [...f.robots]) if (!here.has(g.id)) { if (g !== this.me) { f.remove(g); this.gone(g); } }
    for (const r of robots) if (!f.robots.some(g => g.id === r.id)) { const g = this.puppet(r.id); if (g) { g.puppet = true; this.place(g, r); this.pose(g, r); for (const b of f.all) if (b.where === 'held' && b.owner.id === g.id) { b.owner = g; g.held = b; } } }
    if (msg.f || !this.synced || T >= this.tick || this.tick - T > KEEP - 20) { if (!this.synced || T >= this.tick || this.tick - T > KEEP - 20) this.tick = T + 3 + Math.ceil(lag * RATE); this.hard(robots); this.synced = true; this.margins.length = 0; this.hush = 10; return; }
    if (typeof msg.m === 'number') this.pace(msg.m);
    const h = this.hist[T % KEEP], ok = h?.tick === T, ahead = (this.tick - T) * TICK;
    for (const s of robots) {
      const g = f.robots.find(g => g.id === s.id), w = h?.r[s.id]; if (!g) continue; if (g.puppet) this.pose(g, s); if (g === this.me) { g.count = s.count; g.points = s.points; } g.hab = s.hab; if (!ok || !w) continue;
      this.climb(g, s, w, T); this.fix(g, s, w, T); if (g !== this.me) continue;
      if (s.held !== null && w.held !== null && g.sim.held !== null && Math.abs(wrap(g.sim.held - w.held)) < 1e-6) { const d = wrap(s.held - w.held); if (Math.abs(d) > 0.001) { g.sim.held += d; for (let k = T; k <= this.tick; k++) { const r = this.hist[k % KEEP]?.r[g.id]; if (r && r.held !== null) r.held += d; } } }
      this.poseMiss = s.pose !== w.pose && g.pose === w.pose ? this.poseMiss + 1 : 0; if (this.poseMiss > 3 && g.poses[s.pose]) { this.poseMiss = 0; g.pose = s.pose; g.next = g.back = null; joints(g, s, (j, to) => { j.to = to; }); }
      this.flipMiss = s.flip !== w.flip && g.flip === w.flip ? this.flipMiss + 1 : 0; if (this.flipMiss > 3) { this.flipMiss = 0; g.flip = s.flip; }
    }
    if (ok) this.settle(robots, h);
    if (ok) f.all.forEach((b, i) => this.piece(b, i, h, T, ahead)); f.score = f.sum();
  }
  /** The place on the path of the climb. Small differences are added, a robot that starts or ends its climb gets a moment: the answer may be on its way. */
  climb(g, s, w, T) {
    const d = s.up - w.up, on = s.up > 0; if (on === w.up > 0 && Math.abs(d) < 0.5) { g.upMiss = 0; if (Math.abs(d) < 0.002 || !on || !g.up) return; g.up = Math.max(0.001, g.up + d); for (let k = T; k <= this.tick; k++) { const r = this.hist[k % KEEP]; if (r?.tick === k && r.r[g.id]?.up) r.r[g.id].up += d; } return; }
    if (on === g.up > 0 && Math.abs(s.up - g.up) < 0.5) { g.upMiss = 0; return; } g.upMiss = (g.upMiss ?? 0) + 1; if (g.upMiss < (g === this.me ? 5 : 2)) return; g.upMiss = 0; g.setUp(s.up); if (g === this.me && !on) g.spent = g.want;
  }
  /** Everything as the server says, for the start and after a pause. */
  hard(robots) {
    const { f } = this; f.all.forEach((b, i) => { if (this.codes[i] !== f.code(b)) f.setCode(b, this.codes[i]); }); // twice: a piece can only go where the old one has left
    f.all.forEach((b, i) => { if (this.codes[i] !== f.code(b)) f.setCode(b, this.codes[i]); if (this.codes[i] === 1) this.lay(b, this.where[i], 0); this.miss[i] = 0; });
    for (const r of robots) { const g = f.robots.find(g => g.id === r.id); if (!g) continue; this.place(g, r); this.pose(g, r); if (g === this.me) g.back = g.next = null; } this.off.fill(0); f.score = f.sum(); this.hist = new Array(KEEP);
  }
  place(g, r) { const b = g.sim.body; b.setTranslation(o3(r.p), true); b.setRotation(o4(unit(r.q)), true); b.setLinvel(o3(r.v), true); b.setAngvel(o3(r.w), true); g.sim.held = null; g.setUp(r.up); g.dir = r.dir; g.hab = r.hab; joints(g, r, (j, to, at) => { j.at = at; j.v = 0; }); g.off = { p: [0, 0, 0], q: [0, 0, 0, 1] }; }
  /** What another driver does: his robot goes on doing it until the next message. */
  pose(g, s) { if (g.poses[s.pose]) g.pose = s.pose; g.flip = s.flip; g.sucking = s.sucking; g.sim.gear = s.gear; Object.assign(g.sim.cmd, s.cmd); g.count = s.count; g.points = s.points; g.hab = s.hab; if (g.puppet) { g.sim.held = s.held; g.dir = s.dir; } joints(g, s, (j, to, at) => { j.to = to; j.at += (at - j.at) * 0.12; }); }
  fix(g, s, w, T) {
    const b = g.sim.body, full = minus(s.p, w.p), part = soft(Math.hypot(...full)), dp = full.map(v => v * part), dv = minus(s.v, w.v), dw = minus(s.w, w.w), dq = share(unit(mul(unit(s.q), inv(w.q))), part), far = Math.hypot(...full), turn = 2 * Math.acos(Math.min(1, Math.abs(dq[3]))); this.stats.error += (far - this.stats.error) * 0.05; if (g === this.me) this.stats.worst = Math.max(this.stats.worst, far);
    if (far > 1.2) { this.place(g, s); const o = this.hist; for (let k = T; k <= this.tick; k++) if (o[k % KEEP]) delete o[k % KEEP].r[g.id]; return; }
    const hit = Math.hypot(...dv) > 0.7 ? 0.5 : 0, spin = Math.hypot(...dw) > 2 ? 0.5 : 0; if (far < 0.0015 && turn < 0.003 && !hit && !spin) return; // the motors bring the speed right by themselves. Only after a crash that this browser did not see, the speed is corrected too
    const fade = k => Math.exp(-(k - T) / 6); if (g === this.me) this.stats.fixes++;
    const p = a3(b.translation()), q = a4(b.rotation()), to = unit(mul(dq, q)); b.setTranslation(o3(plus(p, dp)), true); b.setRotation(o4(to), true); if (hit) b.setLinvel(o3(plus(a3(b.linvel()), dv, hit * fade(this.tick))), true); if (spin) b.setAngvel(o3(plus(a3(b.angvel()), dw, spin * fade(this.tick))), true);
    g.off ??= { p: [0, 0, 0], q: [0, 0, 0, 1] }; g.off.p = minus(g.off.p, dp); g.off.q = unit(mul(mul(g.off.q, q), inv(to))); if (g.off.q[3] < 0) g.off.q = g.off.q.map(v => -v);
    for (let k = T; k <= this.tick; k++) { const r = this.hist[k % KEEP]; if (r?.tick !== k || !r.r[g.id]) continue; const o = r.r[g.id]; o.p = plus(o.p, dp); if (hit) o.v = plus(o.v, dv, fade(k)); if (spin) o.w = plus(o.w, dw, fade(k)); o.q = unit(mul(dq, o.q)); }
  }
  /** Robots that lean on each other can come to rest in two ways, and then the small steps of fix() never win. If one that stands still on the server stays wrong for 20 messages, all that stand still take its places exactly. off hides the step. */
  settle(robots, h) {
    const calm = robots.filter(s => Math.hypot(...s.v) < 0.1), list = calm.map(s => ({ s, g: this.f.robots.find(g => g.id === s.id), w: h.r[s.id] })).filter(o => o.g && o.w && Math.hypot(...a3(o.g.sim.body.linvel())) < 0.3); let go = false;
    for (const g of this.f.robots) { const o = list.find(o => o.g === g); g.wrong = o && Math.hypot(...minus(o.s.p, o.w.p)) > 0.02 ? (g.wrong ?? 0) + 1 : 0; if (g.wrong > 20) go = true; } if (!go) return;
    for (const { s, g } of list) { const b = g.sim.body, p = a3(b.translation()), q = a4(b.rotation()), off = g.off ?? { p: [0, 0, 0], q: [0, 0, 0, 1] }; b.setTranslation(o3(s.p), true); b.setRotation(o4(unit(s.q)), true); b.setLinvel(o3(s.v), true); b.setAngvel(o3(s.w), true); g.off = { p: plus(off.p, minus(p, s.p)), q: unit(mul(mul(off.q, q), inv(unit(s.q)))) }; if (g.off.q[3] < 0) g.off.q = g.off.q.map(v => -v); g.wrong = 0; for (const o of this.hist) if (o) delete o.r[g.id]; }
  }
  lay(b, s, ahead) { const p = plus(s.p, s.v, ahead); if (s.v[1] < -0.3 || s.p[1] > 0.5) p[1] -= 4.9 * ahead * ahead; p[1] = Math.max(b.low, p[1]); b.body.setTranslation(o3(p), true); b.body.setLinvel(o3(s.v), true); if (s.q) b.body.setRotation(o4(unit(s.q)), true); }
  piece(b, i, h, T, ahead) {
    const want = this.codes[i], was = h.code[i], now = this.f.code(b);
    if (want !== was) { // the server has it somewhere else. If this browser moved it after that moment, wait for the answer to that
      if (now !== was) { this.miss[i] = 0; return; } const mine = want === 100 + this.me.id || was === 100 + this.me.id || b.by === this.me; if (++this.miss[i] < (mine ? 5 : 1)) return;
      this.miss[i] = 0; if (mine) this.stats.wrong++; this.f.setCode(b, want); if (want === 1) this.lay(b, this.where[i], Math.min(ahead, 0.25)); else if (want === 100 + this.me.id) { this.me.received(); } return;
    }
    this.miss[i] = 0; if (want !== 1 || now !== 1 || b.since > h.t) return; const s = this.where[i], o = i * 6, dp = [0, 1, 2].map(k => s.p[k] - h.pos[o + k]), dv = [0, 1, 2].map(k => s.v[k] - h.pos[o + 3 + k]), far = Math.hypot(...dp), fast = Math.hypot(...dv); if (far < 0.004 && fast < 0.05) return;
    if (b.pile !== null) { if (far < 0.03) return; const n = b.pile; for (const x of this.f.all) if (x.pile === n) { x.pile = null; x.body.setBodyType(this.f.R.RigidBodyType.Dynamic, true); } }
    if (far > 1) { this.lay(b, s, Math.min(ahead, 0.25)); b.since = this.f.t; return; }
    const part = soft(far), pull = fast > 0.4 ? 0.6 : 0.15, d = plus(dp, dv, Math.min(ahead, 0.15) * 0.5).map(v => v * part), p = a3(b.body.translation()), to = plus(p, d); to[1] = Math.max(to[1], b.low * 0.97); const real = minus(to, p); b.body.setTranslation(o3(to), true); b.body.setLinvel(o3(plus(a3(b.body.linvel()), dv, pull)), true); for (let k = 0; k < 3; k++) this.off[i * 3 + k] -= real[k];
    for (let k = T; k <= this.tick; k++) { const r = this.hist[k % KEEP]; if (r?.tick === k && r.code[i] === 1) for (let n = 0; n < 3; n++) { r.pos[o + n] += real[n]; r.pos[o + 3 + n] += dv[n] * pull; } }
  }
  /** Back to a match alone. */
  end() { for (const g of [...this.f.robots]) if (g !== this.me) { this.f.remove(g); this.gone(g); } this.f.remote = false; this.me.off = null; }
}
