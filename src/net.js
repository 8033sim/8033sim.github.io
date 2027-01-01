// What the server and the players tell each other during a match. Numbers are sent as whole numbers to keep the messages short.
import { MOTORS, normal } from './drive.js';
import { ROBOTS } from '#game/robots.js';

export const SUB = 4, RATE = 60; // physics steps in one tick, ticks per second
export const COUNTDOWN = 3 * RATE; // ticks before a match starts
export const SHARE = 2; // the server sends the match every second tick
/** Values that a driver can change, with their limits. */
export const LIMITS = { weight: [60, 125], ratio: [4.5, 9], amps: [30, 120], turn: [180, 900], steer: [300, 1800], grip: [0.6, 1.5], ramp: [0, 40], slow: [15, 80] };
const OWN = ['feed', 'carry', 'hcarry'], POSES = new Set(ROBOTS.flatMap(r => Object.keys(r.poses)).filter(p => !OWN.includes(p))); // a driver cannot ask for the poses that a robot takes by itself
const n4 = v => Math.round(v * 1e4), n3 = v => Math.round(v * 1e3), n1 = v => Math.round(v * 10), num = (v, a, b, or) => Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : or;

// --- the driver: [tick, x, z, turn, flags, ...what was pressed]
export const FLAG = { intake: 1, slow: 2, robot: 4, gear: 8, auto: 16, left: 32, right: 64, hatch: 128, feed: 256, climb: 512 };
export const packInput = (tick, i, pressed) => [tick, n3(i.x), n3(i.z), n3(i.turn), (i.intake && 1) | (i.slow && 2) | (i.robot && 4) | (i.gear && 8) | (i.auto && 16) | (i.align === 'left' && 32) | (i.align === 'right' && 64) | (i.hatch && 128) | (i.feed && 256) | (i.climb && 512), ...pressed];
/** Checks what came over the network. Gives null if it is not an input. */
export function cleanInput(a) {
  if (!Array.isArray(a) || a.length < 5 || a.length > 13 || !a.slice(0, 5).every(Number.isInteger)) return null;
  let [t, x, z, w, f, ...e] = a; x = num(x, -1000, 1000, 0); z = num(z, -1000, 1000, 0); const n = Math.hypot(x, z); if (n > 1000) x = Math.round(x / n * 1000), z = Math.round(z / n * 1000);
  return [t, x, z, num(w, -1000, 1000, 0), f & 1023, ...e.filter(p => p === '!' || POSES.has(p))];
}
/** Gives one robot its input for the next tick. The same code runs on the server and in the browser. */
export function steer(g, [, x, z, turn, f, ...pressed]) {
  if (!g.over) { g.setMode(!!(f & 128), !!(f & 256)); g.setClimb(!!(f & 512), Math.hypot(x, z) > 500 || Math.abs(turn) > 500); } if (!g.over) for (const p of pressed) p === '!' ? g.shoot() : g.choose(p);
  g.autoAim = !!(f & 16); g.sim.gear = !!(f & 8); if (!g.over) { g.intake(!!(f & 1)); g.setAlign(f & 32 ? 'left' : f & 64 ? 'right' : null); }
  g.sim.drive({ x: x / 1000, z: z / 1000, turn: turn / 1000, slow: !!(f & 2), robot: !!(f & 4) });
}
export const REST = [0, 0, 0, 0, 8 + 16];

// --- the match
export function packRobot(g) {
  const b = g.sim.body, p = b.translation(), q = b.rotation(), v = b.linvel(), w = b.angvel(), c = g.sim.cmd, h = g.sim.held;
  return [g.id, n4(p.x), n4(p.y), n4(p.z), n4(q.x), n4(q.y), n4(q.z), n4(q.w), n3(v.x), n3(v.y), n3(v.z), n3(w.x), n3(w.y), n3(w.z), h === null ? null : n4(h), g.pose, (g.flip & 1) | (g.flip >> 1 & 3) << 5 | (g.sim.gear && 2) | (g.sucking && 4) | (c.robot && 8) | (c.slow && 16),
    n3(c.x), n3(c.z), n3(c.turn), c.face === null ? null : n4(c.face), c.nudge ? n3(c.nudge[0]) : 0, c.nudge ? n3(c.nudge[1]) : 0, n3(c.limit), g.count, g.points, n3(g.up), g.dir, g.hab, ...Object.values(g.j).map(j => n1(j.to)), ...Object.values(g.j).map(j => n1(j.at))]; // each robot has its own number of joints
}
export function readRobot(a) {
  const f = a[16], d = v => v / 1e4, m = v => v / 1e3, joints = a.slice(29).map(v => v / 10), n = joints.length / 2;
  return { id: a[0], p: a.slice(1, 4).map(d), q: a.slice(4, 8).map(d), v: a.slice(8, 11).map(m), w: a.slice(11, 14).map(m), held: a[14] === null ? null : d(a[14]), pose: a[15], flip: (f & 1) | (f >> 5 & 3) << 1, gear: !!(f & 2), sucking: !!(f & 4), cmd: { robot: !!(f & 8), slow: !!(f & 16), x: m(a[17]), z: m(a[18]), turn: m(a[19]), face: a[20] === null ? null : d(a[20]), nudge: a[21] || a[22] ? [m(a[21]), m(a[22])] : null, limit: m(a[23]) }, to: joints.slice(0, n), at: joints.slice(n), count: a[24], points: a[25], up: m(a[26]), dir: a[27], hab: a[28] };
}
/** The pieces that changed since the last message. sent: what the players know already. */
export function packPieces(f, sent, full) {
  const out = []; f.all.forEach((b, i) => {
    const code = f.code(b), o = sent[i] ??= { code: -1, p: [0, 0, 0], moving: false }; let send = full || code !== o.code, p, v, moving = false;
    if (code === 1) { p = b.body.translation(); v = b.body.linvel(); moving = b.pile === null && Math.hypot(v.x, v.y, v.z) > 0.02; send ||= moving || o.moving || Math.hypot(p.x - o.p[0], p.y - o.p[1], p.z - o.p[2]) > 0.001; }
    if (!send) return; if (!full) { o.code = code; o.moving = moving; } const e = [i, code]; if (p) { if (!full) o.p = [p.x, p.y, p.z]; e.push(n4(p.x), n4(p.y), n4(p.z), n3(v.x), n3(v.y), n3(v.z)); if (b.kind === 'panel') { const q = b.body.rotation(); e.push(n4(q.x), n4(q.y), n4(q.z), n4(q.w)); } } out.push(e);
  }); return out;
}

// --- the waiting room
/** What the side bays of each cargo ship start with. */
export const cleanShip = s => { const one = k => (typeof s === 'string' ? s : s?.[k]) === 'panels' ? 'panels' : 'cargo'; return { blue: one('blue'), red: one('red') }; };
export const cleanName = v => String(v ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, 14) || 'Driver';
export function cleanPlayer(d) {
  const spec = ROBOTS.find(r => r.id === d?.robot) ?? ROBOTS[0], set = normal(spec), from = d?.set ?? {}, s = d?.spot;
  for (const k in LIMITS) set[k] = num(from[k], ...LIMITS[k], set[k]); if (['swerve', 'tank'].includes(from.drive)) set.drive = from.drive; if (Object.hasOwn(MOTORS, from.motor)) set.motor = from.motor; if (typeof from.hold === 'boolean') set.hold = from.hold;
  return { robot: spec.id, set, hold: d?.hold === 'cargo' ? 'cargo' : 'panel', spot: s && [s.d, s.z, s.turn].every(Number.isFinite) ? { d: num(s.d, 0, 330), z: num(s.z, -165, 165), turn: num(s.turn, -180, 180) } : null };
}
