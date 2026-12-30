// Drives at random and counts what must not happen. node test/random.mjs <swerve|tank|robot number> <minutes> <seed>
import RAPIER from '@dimforge/rapier3d-compat';
import { DriveSim, DT } from '../src/drive.js';
import { Game } from '../src/game.js'; import { robotById } from '../src/robots.js';
import { IN, HALF_L, HALF_W } from '../src/field.js';
await RAPIER.init();
const [, , drive = 'swerve', minutes = 5, seed = 1] = process.argv; let r = +seed * 7919 + 1; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
const s = new DriveSim(RAPIER, /^\d/.test(drive) ? {} : { drive }, robotById(drive)), out = { drive, seed: +seed, minutes: +minutes, outside: 0, tipped: 0, lost: 0, stuck: 0, fastest: 0, highest: 0 }, where = [];
const g = new Game(s); out.balls = 0; out.nan = 0; out.scored = 0; s.reset(); /** WHY=1: pushes every way from the stuck place and says how far it gets and what each wheel does. */
const why = () => { const t = s.body.translation(), q = s.body.rotation(), a = []; for (let k = 0; k < 8; k++) { const p = s.body.translation(); s.drive({ x: Math.cos(k * Math.PI / 4), z: Math.sin(k * Math.PI / 4), turn: 0 }); for (let i = 0; i < 1 / DT; i++) g.step(); const e = s.body.translation(); a.push(+(Math.hypot(e.x - p.x, e.z - p.z) / IN).toFixed(1)); }
  console.log(JSON.stringify({ at: [t.x, t.y, t.z].map(v => +(v / IN).toFixed(1)), q: [q.x, q.y, q.z, q.w].map(v => +v.toFixed(3)), pose: g.pose, held: g.held?.kind, sucking: g.sucking, limit: s.cmd.limit, cmd, upright: s.upright, eighths: a })); };
let cmd = {}, was = s.body.translation(), still = 0, pushed = 0;
for (let i = 0; i < minutes * 60 / DT; i++) {
  if (i % 120 === 0) {
    const p = s.body.translation(), moved = Math.hypot(p.x - was.x, p.z - was.z), jump = moved > 3.5;
    if (jump) { out.lost++; where.push(['jump', +(was.x / IN).toFixed(0), +(was.z / IN).toFixed(0)]); }
    still = moved < 0.02 && Math.hypot(cmd.x ?? 0, cmd.z ?? 0) > 0.5 ? still + 1 : 0; if (still === 12) { if (process.env.WHY) why(); out.stuck++; where.push(['stuck', +(p.x / IN).toFixed(0), +(p.y / IN).toFixed(0), +(p.z / IN).toFixed(0), +(s.heading * 57.3).toFixed(0)]); }
    if (Math.abs(p.x) > HALF_L * IN || Math.abs(p.z) > HALF_W * IN) out.outside++;
    if (!s.upright) { if (++pushed === 1) { out.tipped++; where.push(['tipped', +(p.x / IN).toFixed(0), +(p.z / IN).toFixed(0)]); } } else pushed = 0;
    was = { ...p }; out.highest = Math.max(out.highest, +(p.y / IN).toFixed(1));
    if (rnd() < 0.45) { const a = rnd() * 2 * Math.PI, v = rnd() < 0.7 ? 1 : rnd(); cmd = { x: Math.cos(a) * v, z: Math.sin(a) * v, turn: rnd() < 0.4 ? rnd() * 2 - 1 : 0, slow: rnd() < 0.1, robot: rnd() < 0.2 }; }
    s.drive(cmd);
    const q = rnd(); if (q < 0.15) g.setPose(Object.keys(g.poses)[Math.floor(rnd() * Object.keys(g.poses).length)]); else if (q < 0.3) g.intake(!g.sucking); else if (q < 0.45) g.shoot(); if (i % 72000 === 0) g.newField();
    if (rnd() < 0.02 && !g.held) g.take(g.free(g.panels) ?? g.balls[0]); for (const b of [...g.balls, ...g.panels]) if (b.where === 'field') { const t = b.body.translation(); if (Number.isNaN(t.x + t.y + t.z)) out.nan++; if (t.y < (b.kind === 'panel' ? -0.02 : 0.1) || Math.abs(t.x) > (HALF_L + 5) * IN) out.balls++; } out.scored = Math.max(out.scored, g.score.blue + g.score.red);
  }
  g.step(); out.fastest = Math.max(out.fastest, s.speed / 0.3048);
}
out.fastest = +out.fastest.toFixed(1); console.log(JSON.stringify(out), JSON.stringify(where.slice(0, 12)));
