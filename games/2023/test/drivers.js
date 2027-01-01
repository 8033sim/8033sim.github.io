// Pretend drivers for the 2023 tests. They see the game like a player and give the same input as the keyboard, so they work alone and over the network.
import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, makeWorld, DT } from '../../../src/drive.js'; import { Field, Game, route } from '../game.js'; import { robotById } from '../robots.js'; import { IN, HALF_L } from '../field.js'; import { lying, tip } from '../pieces.js'; import { home } from '../../../src/room.js'; import { packInput, steer, SUB, RATE } from '../../../src/net.js';
await RAPIER.init(); export { RAPIER, DT };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const random = (seed = 1) => { let r = seed * 7919 + 1; return () => (r = r * 48271 % 2147483647) / 2147483647; };

const LANES = [-22, 126]; // z
/** Scores what it holds, gets the next piece and balances at the end. feed: 0 floor, 1 shelf, 2 chute, or a list that it goes through. end: seconds before the end when it goes to the charge station. */
export function driver({ feed = 1, end = 20, kinds = ['cone', 'cube'], first = 0, lane = first % 2 } = {}) { // lane: the way past the charge station, 0 beside the barrier, 1 beside the wall. Only one robot of a side at a time fits in each
  const feeds = [feed].flat(); let n = first, had, way = null, swap = -99, since = 0, free = 0, near = false, side = first % 2 ? 'left' : 'right', row = first, lost = 0, still = 0;
  return (b, t) => {
    const g = b.game, { sim, f } = g; if (!b.mirror?.going || f.over) return {}; const k = g.side === 'blue' ? 1 : -1, me = [g.me.x / IN, g.me.z / IN], kind = kinds[n % kinds.length], from = feeds[n % feeds.length], base = { mode: kind === 'cube', feed: from };
    if (g.held !== had) { if (!g.held && had) n++; had = g.held; since = t; near = false; free = t + 0.25; still = 0; }
    const go = (to, v = 1, face = null, last = false) => {
      const r = last ? { next: to, far: Math.hypot(to[0] - me[0], to[1] - me[1]) } : route(me, to, 20), d = [r.next[0] - me[0], r.next[1] - me[1]], far = Math.hypot(...d) || 1, s = clamp(r.far * 0.02, 0.12, v);
      if (!sim.tank) return { ...base, x: d[0] / far * s, z: d[1] / far * s, turn: face === null ? 0 : clamp(wrap(face - sim.heading) * 1.2, -1, 1) };
      const w = Math.atan2(-d[1], d[0]), e = wrap(w - sim.heading), back = face === null && Math.abs(e) > Math.PI / 2, a = back ? wrap(e + Math.PI) : e; return { ...base, x: (back ? -s : s) * (Math.abs(a) < 0.35 ? 1 : 0), turn: clamp(a * 0.9, -1, 1) };
    };
    if (f.match && f.left < end) { const s = f.stations[g.side].at; return Math.hypot(me[0] - s[0], me[1] - s[2]) > 150 ? go([-k * 90, 50]) : { ...base, climb: true }; } // the button works close to the station
    if (t < free) return base; if (t - since > 9 + lost) { lost = (lost + 3) % 7; since = t; near = false; side = side === 'left' ? 'right' : 'left'; row++; free = t + 1.2; swap = t; } // does not work here: back out and try another place
    if (t < free) return go([me[0] + k * (g.held ? 40 : -40), me[1]], 0.6);
    if (g.held) {
      if (!near) {
        if (me[0] * k > -200) {
          const taken = l => f.robots.some(o => o !== g && o.side === g.side && o.me.x / IN * k < -118 && (o.me.z / IN < 50) === (l === 0)); if (way === null) { way = [lane, 1 - lane].find(l => !taken(l)) ?? null; if (way === null || me[0] * k > -60) { way = null; since = t; return go([-k * (me[0] * k > 0 ? 40 : 95), lane ? 70 : 25]); } }
          since = t; return go(me[0] * k > -110 && Math.abs(me[1] - LANES[way]) > 8 ? [-k * 100, LANES[way]] : [-k * 215, LANES[way]]);
        } near = true; const all = ['low', 'mid', 'high'].filter(h => g.open(h + (g.held.kind === 'cone' ? 'Cone' : 'Cube')).length); return { ...base, press: [all.length ? all[row++ % all.length] : 'low'] }; }
      if (g.pilot?.done && g.ready) { free = t + 0.15; return { ...base, align: side, press: ['!'] }; } if (!g.pilot && g.align) return base; return { ...base, align: side };
    }
    if (me[0] * k < -120) { const l = LANES[(me[1] < 50) === (t - swap > 7) ? 0 : 1]; way = null; if (f.clock > 3 || me[0] * k > -200) return go(me[0] * k < -205 && Math.abs(me[1] - l) > 10 ? [-k * 232, l] : [-k * 95, l]); } way = null;
    if (from === 0) { // the closest one on the carpet that it can take
      const best = g[kind + 's'].filter(b => b.where === 'field').map(b => ({ b, p: b.body.translation() })).filter(o => o.p.y < 0.5 && Math.abs(o.p.x) / IN < HALF_L - 80).sort((x, y) => Math.hypot(x.p.x - g.me.x, x.p.z - g.me.z) - Math.hypot(y.p.x - g.me.x, y.p.z - g.me.z))[0]; if (!best) { n++; return base; }
      const at = [best.p.x / IN, best.p.z / IN], lies = kind === 'cone' && lying(best.b) === 'side', d = lies ? tip(best.b) : [at[0] - me[0], at[1] - me[1]], l = Math.hypot(...d) || 1, u = d.map(v => v / l), face = Math.atan2(-u[1], u[0]), ready = [at[0] - u[0] * 45, at[1] - u[1] * 45], lined = Math.abs((me[0] - at[0]) * u[1] - (me[1] - at[1]) * u[0]) < 3 && Math.abs(wrap(face - sim.heading)) < 0.12 && (me[0] - at[0]) * u[0] + (me[1] - at[1]) * u[1] < -18;
      return lined || !lies && l < 60 ? { ...go([at[0] - u[0] * 12, at[1] - u[1] * 12], 0.35, face, true), intake: true } : go(ready, 0.9, face);
    }
    const others = f.robots.filter(o => o !== g && o.side === g.side && o.me.x / IN * k > 165 && o.me.z / IN < -50); if (others.length && !(me[0] * k > 165 && me[1] < -50) && (from === 2 || others.length > 1 || others.some(o => o.pose.startsWith('chute') || o.held))) { since = t; return go([k * 120, lane ? -75 : -125], 0.6); } // wait until there is room
    const s = from === 1 ? [k * 225, -100] : [k * 222, -95]; if (!near) { if (Math.hypot(me[0] - s[0], me[1] - s[1]) > 60 && !(me[0] * k > 190 && me[1] < -75)) return go(s); near = true; return base; }
    if (!g.pilot && g.align) return base; return { ...base, align: (lane === 0) === (k > 0) ? 'left' : 'right' }; // each has its own shelf
  };
}

/** A match without a network: all robots in one world. */
export class Solo {
  constructor(list, { match = true, seed = 1, hold = i => i % 2 ? 'cube' : 'cone', sides = i => i % 2 ? 'red' : 'blue' } = {}) {
    this.world = makeWorld(RAPIER); this.f = new Field(RAPIER, this.world); this.rnd = random(seed); this.t = 0; this.tick = 0; this.world.step(); const n = { blue: 0, red: 0 };
    this.bots = list.map((r, i) => { const { id, set = {}, drive } = typeof r === 'string' ? { id: r } : r, side = sides(i), g = new Game(new DriveSim(RAPIER, set, robotById(id), this.world), side, this.f, i); g.start.hold = hold(i); const seat = [2, 1, 3][n[side]++], at = home(seat, side), k = side === 'blue' ? 1 : -1; g.sim.reset(k * (at.d - HALF_L) * IN, at.z * IN, (k > 0 ? 0 : Math.PI) + at.turn * Math.PI / 180); return { game: g, spec: g.spec, mirror: { going: true }, drive }; });
    this.f.newField(match); this.f.running = true;
  }
  run(s, each = null, watch = null) { for (let i = 0; i < s * RATE; i++) { this.tick++; for (const b of this.bots) { const o = (each ?? b.drive)?.(b, this.t) ?? {}; steer(b.game, packInput(this.tick, { x: 0, z: 0, turn: 0, gear: true, auto: true, ...o }, o.press ?? [])); } for (let j = 0; j < SUB; j++) this.f.step(); this.t += 1 / RATE; watch?.(); } }
}
