// Makes the robots: node --conditions=game2023 games/2023/tools/make.mjs [b01 a03 ...] [from=<folder of from_design.py>] [to=<folder for a try>] [anyway]     Without names: all of them.
// b: designs in tools/designs/<id>.mjs. a: converted from the block CAD kit by tools/from_design.py, see port.mjs. anyway: also writes a robot with mistakes. remove a03: takes a robot out of the sim.
// Reads a design (simple blocks, joints, poses), finds the joints for each pose, checks it, and writes bots/<id>.json (also for the server) and bots/mesh/<id>.json. A design with a mistake is not written.
import { readdirSync, readFileSync, existsSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { tool, values, carry } from '../../../src/rig.js'; import { MOTORS } from '../../../src/drive.js'; import { NAMES, AIMS } from '../poses.js'; import { IN } from '../field.js'; import { solid } from './blocks.mjs'; import { problems, goals, CONE, CUBE, BUMP } from './check.mjs';
const b64 = a => Buffer.from(a.buffer).toString('base64'), HOME = process.argv.find(w => w.startsWith('to='))?.slice(3) ?? fileURLToPath(new URL('../bots', import.meta.url)), round = (v, n = 3) => +v.toFixed(n) + 0, D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Speed and acceleration of a joint from motor, gears and load: 80 % of the free speed like in 2019, and what is left of the torque at 40 A after the load is held. */
export function motion(j) {
  if (j.speed) return [j.speed, j.accel, ...j.range]; const m = MOTORS[j.motor], Nm = m.kt * 40 * j.motors * j.ratio * 0.85, kg = j.load[0] * 0.4536, rps = m.rpm / 60 / j.ratio * 0.8; // guess: 85 % efficiency, 40 A breaker
  if (j.kind === 'turn') { const r = j.load[1] * IN, a = (Nm - kg * 9.81 * r) / (kg * r * r * 1.3) / D; if (!(a > 0)) throw new Error('a motor is too weak for its arm'); return [round(rps * 360, 0), Math.min(2000, round(a, 0)), ...j.range]; }
  const stages = j.stages ?? 1, force = Nm / (j.drum / 2 * IN) / stages, a = (force - kg * 9.81) / kg / IN; if (!(a > 0)) throw new Error('a motor is too weak for its lift'); return [round(rps * Math.PI * j.drum * stages, 1), Math.min(600, round(a, 0)), ...j.range]; // guess: never more than 2000 deg/s2 or 600 in/s2
}
/** Joint values that bring the tool to x, y and pitch (only the given ones). Small steps downhill, from several starts. */
export function solve(rig, joints, name, goal, fixed, free) {
  const miss = at => { const t = tool(rig, name, at), out = []; if (goal.x !== undefined) out.push(t.p[0] - goal.x); if (goal.y !== undefined) out.push(t.p[1] - goal.y); if (goal.pitch !== undefined) out.push(((Math.atan2(t.d[1], t.d[0]) / D - goal.pitch + 540) % 360 - 180) * 0.2); return out; }; let best = null;
  for (const s of [0.5, 0.25, 0.75, 0.1, 0.9]) {
    const at = { ...fixed }; for (const k of free) { const [, , lo, hi] = joints[k]; at[k] = goal.near?.[k] ?? lo + (hi - lo) * s; }
    for (let i = 0; i < 300; i++) {
      const e = miss(at), J = free.map(k => { const h = 0.01, b = { ...at, [k]: at[k] + h }; return miss(b).map((v, n) => (v - e[n]) / h); }), A = free.map((_, a) => free.map((_, b) => J[a].reduce((q, v, n) => q + v * J[b][n], 0) + (a === b ? 1e-4 : 0))), g = J.map(r => -r.reduce((q, v, n) => q + v * e[n], 0));
      for (let c = 0; c < free.length; c++) for (let r = 0; r < free.length; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < free.length; k++) A[r][k] -= f * A[c][k]; g[r] -= f * g[c]; }
      free.forEach((k, n) => { const [, , lo, hi] = joints[k]; at[k] = clamp(at[k] + clamp(g[n] / A[n][n], -15, 15), lo, hi); });
    }
    const much = Math.hypot(...miss(at)); if (!best || much < best.much) best = { at, much }; if (much < 0.01) break;
  }
  return best;
}
export function make(d) {
  const joints = {}, follow = [], slides = [], bodies = {}, half = d.frame.l / 2, fail = t => { throw new Error(`${d.id}: ${t}`); };
  for (const [k, j] of Object.entries(d.joints)) { if (j.kind === 'slide') slides.push(k); if (j.follow) follow.push({ name: k, of: j.follow, plus: j.plus ?? 0, range: j.range }); else joints[k] = motion(j); }
  for (const [k, b] of Object.entries(d.bodies)) bodies[k] = { ...b, ...(d.joints[b.joint].kind === 'slide' && { slide: true }) };
  const rig = { bodies, follow, slides, rules: d.rules ?? [], tools: d.tools, ...(d.feed && { feed: d.feed }), ...(d.turret && { turret: d.turret }) }, poses = {}, zero = Object.fromEntries(Object.keys(joints).map(k => [k, clamp(0, joints[k][2], joints[k][3])]));
  for (const key in NAMES) {
    const p = d.poses[key]; if (!p) continue; const aim = AIMS[key], piece = /Cone$/.test(key) ? 'cone' : 'cube', name = rig.tools.floor && /^(floor|tip)/.test(key) ? 'floor' : piece, ways = [];
    for (const way of p.ways ?? [p]) {
      const w = { to: { ...zero, ...way.to } }; for (const k of ['face', 'stand', 'side', 'shot', 'tool', 'lying', 'out']) if (way[k] !== undefined) w[k] = way[k]; if (way.goal) {
        // gap: room between the bumper and the field. over: how high the lowest point of the piece is over the goal. out, up: before and over the edge of the chute
        const g = { ...way.goal }, s = goals(key)[0]; w.face = way.face ?? 0; const body = (w.face % 180 ? d.frame.w / 2 : half) + BUMP;
        if (aim) { const deep = aim === 'shelf' ? 7.05 : aim === 'chute' ? 3.2 : Math.abs(s.at[0]) - 271.36; w.stand = round(body + g.gap + deep, 2); const tall = piece === 'cone' ? CONE.mid : CUBE.half; g.x ??= (w.stand - (g.out ?? 0)) * (w.face === 180 ? -1 : 1); g.y ??= s.at[1] + (aim === 'chute' ? g.up : aim === 'shelf' ? tall : g.over + tall); }
        const free = way.free ?? Object.keys(joints).filter(k => !(k in (way.to ?? {})) && k !== 'Jaw'), r = solve(rig, joints, name, g, w.to, free); if (r.much > 0.1) { const t = tool(rig, name, r.at); fail(`${key}: cannot reach x ${round(g.x, 1)} y ${round(g.y, 1)}, only x ${round(t.p[0], 1)} y ${round(t.p[1], 1)}`); } w.to = Object.fromEntries(Object.keys(joints).map(k => [k, round(r.at[k], 2)]));
      }
      ways.push(w);
    }
    poses[key] = { name: NAMES[key], ...(aim !== undefined && { aim }), ways, ...(p.out !== undefined && { out: p.out }) };
  }
  // the look: one mesh for each block and color, points every 1/2 mm
  const lots = {}; for (const b of d.blocks) { if (b.body !== 'base' && !bodies[b.body]) fail(`no body ${b.body}`); const l = lots[`${b.body}|${b.color}`] ??= { body: b.body, color: b.color, v: [], i: [] }, { p, t } = solid(b), n = l.v.length / 3; l.v.push(...p.flat().map(q => Math.round(q * IN * 2000))); l.i.push(...t.flat().map(q => q + n)); }
  let wide = Math.hypot(half + 2, d.frame.w / 2 + 2), high = 0, tall = 0; const show = values(rig, (poses.midCone ?? poses.midCube ?? poses.lowCube).ways[0].to), rest = values(rig, poses.stow.ways[0].to);
  for (const b of d.blocks) for (const q of solid(b).p) { const a = carry(rig, b.body, show, q, q).p; wide = Math.max(wide, Math.hypot(a[0], a[2])); high = Math.max(high, a[1]); tall = Math.max(tall, carry(rig, b.body, rest, q, q).p[1]); }
  const t = d.drive, lot = d.lots ?? Object.values(lots).map(l => ({ body: l.body, color: l.color, v: b64(new Int16Array(l.v)), i: b64(new Uint16Array(l.i)) })), faces = new Set(Object.keys(poses).filter(k => AIMS[k]?.row !== undefined).flatMap(k => poses[k].ways.map(w => w.face)));
  const bot = { id: d.id, team: d.number, robot: d.name, by: d.name, group: d.group, kind: d.kind, line: d.line, good: d.good, weak: d.weak, scores: d.turret ? 'every side' : SIDES(faces), size: { ...d.frame }, tall: round(tall, 0),
    ...(!(d.tools.cone && d.tools.cube) && { only: d.tools.cone ? 'cone' : 'cube' }), set: { drive: t.type, motor: t.motor, weight: d.weight, ratio: t.ratio ?? 6.75, wheel: t.wheel ?? 4, amps: t.type === 'swerve' ? t.amps : 80 }, real: t.type, ...(t.type === 'tank' && { tank: { motor: t.motor, motors: t.motors, high: t.high, amps: t.amps, wheel: t.wheel, space: t.space, half: t.half, drop: t.drop ?? 0.1 } }),
    cog: d.cog, face: null, ...(d.turret && { turret: joints[d.turret].slice(2) }), angle: d.angle ?? 20, joints, poses, rig, pub: 'A design, not a real robot. Sizes, reach and gears from its blocks.' };
  return { bot, mesh: { extent: [round(wide * IN), round(high * IN)], lots: lot } };
}
const SIDES = faces => { const h = f => faces.has(f), l = [[0, 'front'], [180, 'back'], [90, 'left'], [-90, 'right']].filter(([f]) => h(f)).map(([, w]) => w); return l.length === 1 ? `the ${l[0]}` : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`; };
/** The lists that the sim imports: every robot in bots/. */
export function index() {
  const ids = readdirSync(HOME).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort(), list = what => `// Made by tools/make.mjs. Do not change it by hand.\n${ids.map((id, i) => `import b${i} from './${id}.json' with { type: 'json' };\n`).join('')}export const ${what};\n`;
  writeFileSync(`${HOME}/index.js`, list(`BOTS = [${ids.map((_, i) => `b${i}`).join(', ')}]`)); writeFileSync(`${HOME}/mesh/index.js`, list(`MESHES = { ${ids.map((id, i) => `'${id}': b${i}`).join(', ')} }`)); console.log(`${ids.length} robots in bots/`);
}
const main = process.argv[1] === fileURLToPath(import.meta.url), show = bot => { for (const k in bot.poses) for (const w of bot.poses[k].ways) console.log(`   ${k}: ${JSON.stringify(w.to)}${w.stand ? ` stand ${w.stand}` : ''}${w.side ? ` side ${w.side}` : ''}${w.face ? ` face ${w.face}` : ''}${w.shot ? ` shot ${bot.poses[k].out} m/s` : ''}`); };
if (main) {
  const words = process.argv.slice(2), anyway = words.includes('anyway'), from = words.find(w => w.startsWith('from='))?.slice(5) ?? fileURLToPath(new URL('../../../ref/2023/port', import.meta.url)), ids = words.filter(w => /^[ab]\d\d$/.test(w)), { port } = await import('./port.mjs'); mkdirSync(`${HOME}/mesh`, { recursive: true });
  const every = [...readdirSync(new URL('designs', import.meta.url)).filter(f => f.endsWith('.mjs')).map(f => f.slice(0, -4)), ...(existsSync(from) ? readdirSync(from).filter(f => existsSync(`${from}/${f}/robot.json`)) : [])].sort(), result = [];
  if (words.includes('remove')) for (const id of ids.splice(0)) { for (const f of [`${HOME}/${id}.json`, `${HOME}/mesh/${id}.json`, fileURLToPath(new URL(`designs/${id}.json`, import.meta.url))]) rmSync(f, { force: true }); every.length = 0; } // never delete these files by hand: the lists in index.js would be wrong, and nothing starts
  for (const id of ids.length ? ids : every) try {
    let bot, mesh, wrong, look = []; const t0 = Date.now();
    if (id[0] === 'a') { // a converted design. Its blocks stay here for the tests
      const d = JSON.parse(readFileSync(`${from}/${id}/robot.json`, 'utf8')), r = port(d, JSON.parse(readFileSync(`${from}/${id}/mesh.json`, 'utf8')), { make, solve }); ({ bot, mesh, wrong, look } = r); look = [...d.notes, ...look];
      if (!wrong.length || anyway) writeFileSync(HOME.endsWith('bots') ? new URL(`designs/${id}.json`, import.meta.url) : `${HOME}/mesh/${id}.blocks`, JSON.stringify({ blocks: d.blocks, look: r.look }) + '\n');
    } else { const d = (await import(`./designs/${id}.mjs`)).default; ({ bot, mesh } = make(d)); wrong = problems(bot, d.blocks, { say: t => console.log(`   ${t}`) }); }
    console.log(`${id} ${bot.robot}: joints ${Object.entries(bot.joints).map(([k, j]) => `${k} ${j[0]} /s ${j[1]} /s2`).join(', ')}`); show(bot);
    for (const t of look) console.log(`   LOOK ${t}`); for (const t of wrong) console.log(`   WRONG ${t}`); const ok = !wrong.length || anyway; result.push(`${id} ${bot.robot}: ${wrong.length ? `${wrong.length} faults, ${anyway ? 'written anyway' : 'NOT written'}` : 'good'}, ${look.length} notes, ${((Date.now() - t0) / 1000).toFixed(1)} s`); if (wrong.length) process.exitCode = 1; if (!ok) continue;
    writeFileSync(`${HOME}/${id}.json`, JSON.stringify(bot) + '\n'); writeFileSync(`${HOME}/mesh/${id}.json`, JSON.stringify(mesh) + '\n');
  } catch (e) { process.exitCode = 1; result.push(`${id}: NOT MADE ${e.message}`); console.error(`NOT MADE ${id} ${e.stack}`); }
  console.log(result.join('\n')); index();
}
