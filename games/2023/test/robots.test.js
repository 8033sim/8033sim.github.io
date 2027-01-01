// Every robot of 2023 against the manual, the field and itself. node --conditions=game2023 --test games/2023/test/robots.test.js     ROBOT=b01 runs only that one.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { ROBOTS, GROUPS, groupOf, robotById } from '../robots.js'; import { MESHES } from '../bots/mesh/index.js'; import { NAMES, AIMS } from '../poses.js'; import { NODES } from '../field.js'; import { tool } from '../../../src/rig.js';
import { make } from '../tools/make.mjs'; import { problems, goals, stands, onField, depth, hull, path, LIMIT, BUMP, CONE, CUBE } from '../tools/check.mjs'; import { CONE as REAL, CUBE as SOFT } from '../pieces.js';
const some = process.env.ROBOT?.split(','), copy = v => JSON.parse(JSON.stringify(v));
test('the sizes of the pieces are the same as in pieces.js', () => { assert.ok(Math.abs(CONE.tall - REAL.tall) < 0.1 && Math.abs(CONE.foot - REAL.base / 2) < 0.1 && Math.abs(CONE.mid - REAL.tall / 2) < 0.1); assert.equal(CUBE.half * 2, SOFT.size); });
test('the list of robots', () => { assert.ok(ROBOTS.length); assert.deepEqual(GROUPS, ['Archetypes']); for (const r of ROBOTS) { assert.equal(robotById(r.id), r); assert.ok(MESHES[r.id].lots.length); assert.ok(GROUPS.includes(groupOf(r))); } assert.equal(robotById('nobody'), ROBOTS[0]); });
test('solids: touching, crossed and turned blocks', () => {
  const cube = (x, y, z, h = 1) => hull([-h, h].flatMap(a => [-h, h].flatMap(b => [-h, h].map(c => [x + a, y + b, z + c])))), c = Math.SQRT1_2, turned = x => hull([-1, 1].flatMap(a => [-1, 1].flatMap(b => [-1, 1].map(d => [x + (a - b) * c, (a + b) * c, d]))));
  assert.equal(depth(cube(0, 0, 0), cube(2.1, 0, 0)), 0); assert.ok(Math.abs(depth(cube(0, 0, 0), cube(1.5, 0, 0)) - 0.5) < 1e-6); assert.ok(Math.abs(depth(cube(0, 0, 0), turned(2.2)) - (1 + Math.SQRT2 - 2.2)) < 1e-6); assert.equal(depth(cube(0, 0, 0), turned(2.5)), 0);
});
for (const bot of ROBOTS) {
  if (some && !some.includes(bot.id)) continue; const name = `${bot.id} ${bot.robot}`, { default: design } = await import(`../tools/designs/${bot.id}.mjs`);
  test(`${name}: the files come from the design`, () => { const m = make(design); for (const [f, v] of [[`${bot.id}.json`, m.bot], [`mesh/${bot.id}.json`, m.mesh]]) assert.equal(readFileSync(new URL(`../bots/${f}`, import.meta.url), 'utf8'), JSON.stringify(v) + '\n', `${f} is old: run tools/make.mjs`); });
  test(`${name}: nothing is wrong in any pose or on the way`, () => assert.deepEqual(problems(bot, design.blocks), []));
  test(`${name}: limits of the manual`, () => { const { l, w } = bot.size; assert.ok(bot.set.weight <= 125); assert.ok(2 * (l + w) <= 120); assert.ok(bot.tall <= 54); assert.ok(bot.poses.stow); for (const k in bot.poses) assert.ok(NAMES[k], k); assert.ok(bot.rig.tools.cone || bot.rig.tools.cube); });
  test(`${name}: stand and face bring the piece to all columns on both sides`, () => {
    for (const key in bot.poses) { const aim = AIMS[key]; if (aim?.row === undefined) continue; const list = goals(key); assert.equal(list.length, aim.row ? aim.piece === 'cone' ? 12 : 6 : 18);
      for (const w of bot.poses[key].ways) for (const g of list) { const s = stands(g, w, bot.size), p = onField(s, tool(bot.rig, aim.piece, w.to).p), half = (w.face % 180 ? bot.size.w : bot.size.l) / 2 + BUMP;
        assert.ok(Math.abs(s.at[0]) < 271.36 - half + 0.01, `${key}: the bumper is in the grid`); assert.equal(Math.sign(s.at[0]), g.side === 'red' ? 1 : -1); const d = Math.abs(p[0]) - Math.abs(g.at[0]); assert.ok(Math.abs(d) < ((bot.poses[key].out ?? 0) > 0.3 ? 30 : 1), `${key} ${g.i}: ${d}`); assert.ok(Math.abs(p[2] - g.at[2]) < (g.kind === 'hybrid' ? 4 : 0.5), `${key} ${g.i}`); } }
  });
  test(`${name}: every pose after every other one arrives`, () => { let slow = 0, what = ''; const all = Object.entries(bot.poses).flatMap(([k, p]) => p.ways.map(w => [k, w.to])); for (const [a, from] of all) for (const [b, to] of all) { const p = path(bot, from, to, 1000); assert.ok(!p.stuck, `${a} to ${b} never arrives`); if (p.at(-1).t > slow) slow = p.at(-1).t, what = `${a} to ${b}`; } assert.ok(slow < 4); console.log(`   ${name}: slowest move ${slow.toFixed(1)} s, ${what}`); });
  test(`${name}: the checks find mistakes`, () => { // the same robot with a fault each time
    const find = (change, text) => { const b = copy(bot), blocks = copy(design.blocks); change(b, blocks); const list = problems(b, blocks); assert.ok(list.some(t => text.test(t)), `${text}: ${list.slice(0, 3)}`); }, high = bot.poses.highCone ? 'highCone' : bot.poses.midCone ? 'midCone' : 'midCube', only = b => { b.poses = { stow: b.poses.stow, ...Object.fromEntries(Object.entries(b.poses).filter(([k]) => k === high || k.startsWith('carry'))) }; };
    find(b => { only(b); b.set.weight = 126; }, /weighs/); find(b => { only(b); b.size.l = 34; }, /around/); find(b => { only(b); b.poses[high].ways[0].stand -= 6; }, /bumper is .* in the grid/); find(b => { only(b); b.poses[high].ways[0].stand += 6; }, /away from the goal/); find(b => { only(b); b.rig.rules = []; b.rig.follow = []; }, /./);
    find((b, blocks) => { only(b); blocks.push({ body: 'base', color: '#fff', size: [2, 2, 2], at: [b.size.l / 2 + 2, 20, 0], turn: 0 }); }, /outside/); find((b, blocks) => { only(b); blocks.push({ body: 'base', color: '#fff', size: [2, 2, 2], at: [0, 55, 0], turn: 0 }); }, /in high/);
    const way = bot.poses[high].ways[0].to, k = Object.keys(way).find(j => way[j]); find(b => { only(b); b.poses[high].ways[0].to[k] = b.joints[k][3] + 5; }, /outside of/);
  });
}
test('every node has a robot that reaches it', { skip: ROBOTS.length < 6 && 'not all robots are there yet' }, () => { for (const n of NODES) assert.ok(ROBOTS.some(r => Object.keys(r.poses).some(k => goals(k).some(g => g.i === n.i && AIMS[k]?.row === n.row)))); });
