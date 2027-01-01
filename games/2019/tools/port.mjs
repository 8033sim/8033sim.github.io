// Puts robots into the sim: node tools/port.mjs <port folder> [<port folder> ...]     PORTING.md explains the folder.
// Writes bots/<id>.json (how the robot works, also for the server) and bots/mesh/<id>.json (how it looks), and tries every pose against the goals of the field.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const HOME = existsSync('games/2019/bots') ? 'games/2019/bots' : 'bots'; if (!existsSync(`${HOME}/index.js`)) { mkdirSync(HOME, { recursive: true }); writeFileSync(`${HOME}/index.js`, 'export const BOTS = [];\n'); }
const { NAMES, AIMS, tool, values, carry } = await import('../../../src/rig.js'), { field, lands, PINS } = await import('#game/game.js'), { ROBOT, MOTORS } = await import('../../../src/drive.js'), { IN } = await import('#game/field.js');
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], round = (v, n = 3) => +v.toFixed(n) + 0, D = Math.PI / 180, { bays, ports } = field();
const fail = (id, text) => { throw new Error(`${id}: ${text}`); };

/** Triangles of a binary or a text STL. */
function stl(file) {
  const b = readFileSync(file), n = b.length > 84 ? b.readUInt32LE(80) : 0, out = [];
  if (b.length === 84 + 50 * n) { for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) out.push(b.readFloatLE(84 + i * 50 + 12 + k * 4)); return out; }
  for (const m of b.toString('latin1').matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) out.push(+m[1], +m[2], +m[3]); if (!out.length) throw new Error(`${file} is not an STL`); return out;
}

export function port(folder) {
  const d = JSON.parse(readFileSync(join(folder, 'robot.json'), 'utf8')), id = d.id ?? '?', notes = []; for (const k of ['id', 'name', 'group', 'frame', 'weight', 'drive', 'joints', 'bodies', 'tools', 'poses', 'parts']) if (d[k] === undefined) fail(id, `robot.json has no "${k}"`);
  if (!/^[a-z0-9-]{1,20}$/.test(id)) fail(id, 'id: only small letters, digits and -'); if (!d.tools.cargo && !d.tools.panel) fail(id, 'needs a tool for cargo or for panels');
  // --- from the axes of the CAD to the axes of the sim: forward, up, right. unit: how many inches is one unit of the CAD
  const f = d.front ?? [0, -1, 0], up = d.up ?? [0, 0, 1], r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]], way = v => [dot(v, f), dot(v, up), dot(v, r)], unit = { in: 1, mm: 1 / 25.4, m: 1 / 0.0254 }[d.units ?? 'in'] ?? fail(id, 'units: in, mm or m'), origin = d.origin ?? [0, 0, 0], at = v => way(v.map((q, i) => (q - origin[i]) * unit));
  const len = v => { const n = Math.hypot(...v); return way(v).map(q => round(q / n, 5)); }, r3 = v => v.map(q => round(q));
  const joints = {}, follow = [], slides = [], bodies = {}, rest = {};
  for (const [k, j] of Object.entries(d.joints)) { const s = j.kind === 'slide'; if (!s && j.kind !== 'turn') fail(id, `joint ${k}: kind is slide or turn`); if (j.climb) { rest[k] = j.rest ?? 0; if (s) slides.push(k); } else if (j.follow) follow.push({ name: k, of: j.follow, plus: j.plus ?? 0, range: j.range }); else { joints[k] = [j.speed ?? (s ? 50 : 250), j.accel ?? (s ? 300 : 1200), ...j.range]; if (s) slides.push(k); } }
  for (const x of follow) for (const m in x.of) if (!joints[m]) fail(id, `joint ${x.name} follows ${m}, which is not a driven joint`);
  for (const [k, b] of Object.entries(d.bodies)) { if (!d.joints[b.joint]) fail(id, `body ${k}: no joint ${b.joint}`); if (b.on !== 'base' && !d.bodies[b.on]) fail(id, `body ${k} is on ${b.on}, which does not exist`); bodies[k] = { on: b.on, joint: b.joint, at: r3(at(b.at ?? origin)), axis: len(b.axis), ...(d.joints[b.joint].kind === 'slide' && { slide: true }) }; }
  const rig = { bodies, follow, slides, rules: d.rules ?? [], tools: {}, ...(Object.keys(rest).length && { rest }) }; for (const [k, t] of Object.entries(d.tools)) { if (t.body !== 'base' && !bodies[t.body]) fail(id, `tool ${k}: no body ${t.body}`); rig.tools[k] = { body: t.body, at: r3(at(t.at)), way: len(t.way), ...(t.both && { both: true }), ...(t.wide && { wide: t.wide }), ...(k === 'floor' && { piece: t.piece ?? 'cargo' }) }; }
  if (d.turret) { if (!joints[d.turret]) fail(id, `no joint ${d.turret} for the turret`); rig.turret = d.turret; }
  const only = !rig.tools.panel ? 'cargo' : !rig.tools.cargo ? 'panel' : undefined, size = { l: d.frame.l, w: d.frame.w };
  // --- poses: which way they work, and how they score
  const poses = {}, speeds = {};
  for (const key of Object.keys(NAMES)) {
    let list = d.poses[key]; if (!list) continue; if (!Array.isArray(list)) list = [list]; const panel = /^h(?!load|carry)/.test(key), aim = AIMS[key], piece = aim === undefined ? null : key[0] === 'h' ? 'panel' : 'cargo'; if (piece && !rig.tools[piece]) fail(id, `pose ${key} needs the tool ${piece}`); const ways = [];
    for (const j of list) {
      for (const k in j) { if (!joints[k]) fail(id, `pose ${key}: no driven joint ${k}`); if (j[k] < joints[k][2] - 0.02 || j[k] > joints[k][3] + 0.02) fail(id, `pose ${key}: ${k} = ${j[k]} is outside of ${joints[k].slice(2)}`); }
      const to = Object.fromEntries(Object.keys(joints).map(k => [k, round(j[k] ?? 0)]));
      for (const back of piece === 'cargo' && rig.tools.cargo.both ? [false, true] : [false]) {
        const name = key === 'floor' ? 'floor' : piece, w = { to }; if (back) w.back = true; if (!name) { ways.push(w); continue; }
        const t = tool(rig, name, to, back), flat = Math.hypot(t.d[0], t.d[2]), deg = flat < 0.05 ? Math.atan2(-t.p[2], t.p[0]) / D : Math.atan2(-t.d[2], t.d[0]) / D; w.face = rig.turret ? 0 : [0, 90, 180, -90].reduce((a, b) => { const e = v => Math.abs(Math.atan2(Math.sin((v - deg) * D), Math.cos((v - deg) * D))); return e(b) < e(a) - 1e-6 ? b : a; });
        const a = w.face * D, out = [Math.cos(a), 0, -Math.sin(a)], right = [Math.sin(a), 0, Math.cos(a)], reach = dot(t.p, out), side = dot(t.p, right); if (Math.abs(side) > 0.3 && !rig.turret) w.side = round(side, 2);
        if (piece === 'panel' && Math.abs(t.d[1]) > 0.2) notes.push(`${key}: the panel is tilted ${(Math.asin(t.d[1]) / D).toFixed(0)}° against the hatch`);
        // a tank that scores to its side turns on the spot beside the goal, if the tool reaches far enough
        const beside = d.drive.type === 'tank' && w.face % 180 ? round(Math.hypot(size.l / 2, size.w / 2) + ROBOT.bumper + 0.2, 1) : 0;
        // the robot stands in front of a goal of this kind. touch: distance from its middle to the goal with the bumper against the wall
        const goal = key === 'floor' ? null : key === 'load' ? null : key === 'hload' ? PINS[0] : panel ? bays.find(b => b.level === aim) : ports.find(p => p.level === aim), touch = (w.face % 180 ? size.w : size.l) / 2 + ROBOT.bumper + (goal?.kind === 'top' ? 4.2 : 0);
        if (piece === 'panel') { const lo = Math.max(touch, reach - 1.5), hi = reach + 4; w.stand = round(Math.max(touch + 0.6, beside && reach + 3.5 > beside ? beside : reach + 1.2), 1); if (Math.abs(t.p[1] - goal.at[1]) > 3) notes.push(`${key}: the panel is at ${t.p[1].toFixed(1)} in, the hatch at ${goal.at[1]} in`); if (hi < lo + 0.5) notes.push(`${key}: the panel does not reach the hatch, ${(touch - reach).toFixed(1)} in are missing`); }
        else if (goal) {
          // the ball speed that leaves the driver the most room, from the bumper on the wall to 34 in back
          const n = goal.n, turn = Math.atan2(n[2], -n[0]) - a, c = Math.cos(turn), s = Math.sin(turn), world = v => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c], p0 = world([t.p[0] - side * right[0], t.p[1], t.p[2] - side * right[2]]), v0 = world(t.d);
          const flat = (x, v) => { const y = v0[1] * v, along = dot(v0, n) * v, t = (x + dot(p0, n) - 6) * IN / -along; return goal.kind !== 'port' || t <= 0 || Math.abs(y - 9.81 * t) < Math.abs(along) * 0.9; }; // a ball that comes too steep hits the rim
          const good = (x, v, more) => flat(x, v) && [1 - more, 1, 1 + more].every(e => lands([goal], p0.map((q, i) => (goal.at[i] * (i !== 1) + n[i] * x + q) * IN), v0.map(q => q * v * e))); let best = null;
          for (const more of [0.03, 0.012]) if (!best) for (const v of d.poses[key].out ? [d.poses[key].out] : Array.from({ length: 71 }, (_, i) => 1 + i / 10)) { let from = null, to2 = null; for (let x = touch + 0.3; x < touch + 34; x += 0.5) if (good(x, v, more)) { from ??= x; to2 = x; } else if (from !== null) break; if (from === null) continue; const score = Math.min(to2 - from, 6) - (from - touch) * 0.15 - v * 0.6; if (!best || score > best.score) best = { v, from, to: to2, score, more }; }
          if (!best) { notes.push(`${key}${w.face ? ` to ${w.face}°` : ''} is left out: no ball speed scores (cargo at ${t.p[1].toFixed(1)} in, ${reach.toFixed(1)} in out, ${(Math.asin(t.d[1]) / D).toFixed(0)}° up)`); continue; }
          w.out = round(best.v, 1); w.stand = round(best.from + Math.min(2, (best.to - best.from) / 2), 1); (speeds[key] ??= []).push(`${w.face}°: ${best.v.toFixed(1)} m/s from ${(best.from - touch).toFixed(1)} to ${(best.to - touch).toFixed(1)} in off the wall`); if (best.more < 0.03) notes.push(`${key} needs an exact ball speed: 3 % off is a miss`); if (best.to - best.from < 1.5) notes.push(`${key} is hard: only ${(best.to - best.from).toFixed(1)} in of room`);
        }
        if (key === 'load') { w.stand = round(beside && beside - reach < 17 ? beside : touch + 1.5, 1); if (touch - reach > 19) notes.push(`load: the cargo stays ${(touch - reach).toFixed(0)} in away from the wall`); }
        ways.push(w);
      }
    }
    if (ways.length) { poses[key] = { name: NAMES[key], ...(aim !== undefined && { aim }), ...(panel && { panel: true }), ways }; const o = ways.find(w => w.out); if (o) poses[key].out = o.out; for (const w of ways) if (w.out === poses[key].out) delete w.out; }
  }
  if (!poses.stow) fail(id, 'needs a pose "stow"'); if (poses.feed) rig.feed = d.feed ?? 0.8; if (only !== 'panel' && !poses.load && !poses.floor) fail(id, 'cannot get cargo: needs a pose "load" or "floor"'); if (only !== 'cargo' && !poses.hload) fail(id, 'cannot get panels: needs a pose "hload"');
  if (poses.floor) { const t = tool(rig, 'floor', poses.floor.ways[0].to), h = rig.tools.floor.piece === 'panel' ? 0 : 6.5; if (Math.abs(t.p[1] - h) > 2.5) notes.push(`floor: the tool is ${t.p[1].toFixed(1)} in high, the piece ${h} in`); }
  // --- the climb: every step gets all joints that move in it
  let climb; if (d.climb) {
    const { level, face = 0, edge, steps, hang, hold, deck } = d.climb, names = new Set(steps.flatMap(s => Object.keys(s.to ?? {}))); if (![2, 3].includes(level)) fail(id, 'climb: level is 2 or 3'); if (!(edge > 0) || !steps?.length) fail(id, 'climb: needs edge and steps');
    for (const k of names) if (!d.joints[k]) fail(id, `climb: no joint ${k}`); let t = 0, to = Object.fromEntries([...names].map(k => [k, rest[k] ?? poses.stow.ways[0].to[k] ?? 0])), at = { on: 0, up: 0, tilt: 0 };
    climb = { level, face, edge, ...(hang && { hang }), ...(hold && { hold }), ...(deck && { deck }), steps: steps.map(s => { t += s.time ?? 0; to = { ...to, ...s.to }; at = { on: s.on ?? at.on, up: s.up ?? at.up, tilt: s.tilt ?? at.tilt }; return { t: round(t), ...at, to }; }) };
  }
  // --- the look: one mesh for each block and color, points every 1/2 mm
  const lots = {}; for (const p of d.parts) {
    if (p.body !== 'base' && !bodies[p.body]) fail(id, `part ${p.file}: no body ${p.body}`); const lot = lots[`${p.body}|${p.color}`] ??= { body: p.body, color: p.color, seen: new Map(), v: [], i: [] }, t = stl(join(folder, p.file));
    for (let i = 0; i < t.length; i += 9) { const n = [0, 3, 6].map(k => { const q = at(t.slice(i + k, i + k + 3)).map(v => Math.round(v * IN * 2000)), key = q.join(); let x = lot.seen.get(key); if (x === undefined) { x = lot.seen.size; lot.seen.set(key, x); lot.v.push(...q); } return x; }); if (n[0] !== n[1] && n[1] !== n[2] && n[0] !== n[2]) lot.i.push(...n); }
  }
  const b64 = a => Buffer.from(a.buffer).toString('base64'), all = Object.values(lots), show = (poses.r2 ?? poses.h2 ?? poses.r1 ?? poses.h1).ways[0].to, v = values(rig, show); let wide = 0, high = 0, tall = 0;
  for (const l of all) { if (l.seen.size > 65535) fail(id, 'too many points in one color: export with fewer faces'); for (let i = 0; i < l.v.length; i += 3) { const p = l.v.slice(i, i + 3).map(q => q / 2000 / IN), { p: q } = carry(rig, l.body, v, p, p); wide = Math.max(wide, Math.hypot(q[0], q[2])); high = Math.max(high, q[1]); const s = carry(rig, l.body, values(rig, poses.stow.ways[0].to), p, p).p; tall = Math.max(tall, s[1]); } }
  wide = Math.max(wide, Math.hypot(size.l / 2 + 2, size.w / 2 + 2)); const tris = all.reduce((s, l) => s + l.i.length / 3, 0); if (tris > 40000) notes.push(`${tris} triangles is a lot: export with fewer faces`);
  const t = d.drive, faces = k => new Set((poses[k]?.ways ?? []).map(w => w.face)), words = s => { const h = v => s.has(v); return h(0) && h(90) && h(-90) ? 'front, left and right' : h(0) && h(180) ? 'front and back' : h(90) && h(-90) ? 'left and right' : h(180) ? 'the back' : h(90) ? 'the left' : h(-90) ? 'the right' : 'the front'; }, c = words(faces('r1')), h = words(faces('h1')), scores = rig.turret ? 'any side' : only === 'panel' ? h : only === 'cargo' || c === h ? c : `cargo ${c.replace('the ', '')}, panels ${h.replace('the ', '')}`;
  if (!MOTORS[t.motor]) fail(id, `motor: one of ${Object.keys(MOTORS).join(', ')}`); const low = rig.tools.floor && poses.floor ? tool(rig, 'floor', poses.floor.ways[0].to).p : null;
  const bot = { id, team: d.number ?? id, robot: d.name, by: d.by ?? d.name, group: d.group, kind: d.kind, line: d.line ?? '', good: d.good, weak: d.weak, scores, size, tall: round(tall, 0), only, set: { drive: t.type, motor: t.motor, weight: d.weight, ratio: t.type === 'swerve' ? t.ratio : 6.75, wheel: t.type === 'swerve' ? t.wheel : 4, amps: t.type === 'swerve' ? t.amps : 80 }, real: t.type, ...(t.type === 'tank' && { tank: { motor: t.motor, motors: t.motors, high: t.high, ...(t.low && { low: t.low }), amps: t.amps, wheel: t.wheel, space: t.space, half: t.half, drop: t.drop ?? 0.1 } }), cog: d.cog ?? 9, face: null, angle: d.angle ?? 20, ...(rig.turret && { turret: joints[rig.turret].slice(2) }),
    ...(low && (rig.tools.floor.piece === 'panel' ? { disc: [round(low[0], 1), 0] } : { mouth: [round(low[0], 1), round(low[1], 1)] })), joints, poses, rig, ...(climb && { climb }), pub: d.pub ?? 'A design, not a real robot. Sizes, reach and gears from its block CAD.' };
  mkdirSync(`${HOME}/mesh`, { recursive: true }); writeFileSync(`${HOME}/${id}.json`, JSON.stringify(bot) + '\n'); writeFileSync(`${HOME}/mesh/${id}.json`, JSON.stringify({ extent: [round(wide * IN), round(high * IN)], lots: all.map(l => ({ body: l.body, color: l.color, v: b64(new Int16Array(l.v)), i: b64(new Uint16Array(l.i)) })) }) + '\n');
  console.log(`${id} ${d.name}: ${tris} triangles, scores to ${scores}${only ? `, only ${only}` : ''}`); for (const k in speeds) console.log(`   ${NAMES[k]}: ${speeds[k].join('; ')}`); for (const n of notes) console.log(`   LOOK: ${n}`); return notes;
}
/** The lists that the sim imports: every robot in bots/. */
export function index() {
  const ids = readdirSync(HOME).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort(), name = i => `b${i}`, list = (dir, what) => `// Made by tools/port.mjs. Do not change it by hand.\n${ids.map((id, i) => `import ${name(i)} from './${id}.json' with { type: 'json' };`).join('\n')}\nexport const ${what};\n`;
  writeFileSync(`${HOME}/index.js`, list('', `BOTS = [${ids.map((_, i) => name(i)).join(', ')}]`)); mkdirSync(`${HOME}/mesh`, { recursive: true }); writeFileSync(`${HOME}/mesh/index.js`, list('', `MESHES = { ${ids.map((id, i) => `'${id}': ${name(i)}`).join(', ')} }`)); console.log(`${ids.length} robots in bots/`);
}
let bad = 0; for (const f of process.argv.slice(2)) try { port(f); } catch (e) { bad++; console.error(`NOT PORTED ${e.message}`); }
index(); if (bad) process.exitCode = 1;
