// node --conditions=game2023 --test games/2023/test/field.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fieldPieces, NODES, SHELVES, CHUTES, MARKS, STATIONS, WALL, HALF_L, HALF_W, inside } from '../field.js';

const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a}, expected ${b}`);
const all = fieldPieces(), solid = all.filter(p => p.solid), FRONT = HALF_L - 54.25; // manual: 4 ft 8 1/4 in with the tape of 2 in
const span = p => p.kind === 'box' ? [[p.x0, p.x1], [p.y0, p.y1], [p.z0, p.z1]] : [0, 1, 2].map(i => [Math.min(...p.points.map(v => v[i])), Math.max(...p.points.map(v => v[i]))]);
/** Is the point in this shape? The hulls of this field are all a flat outline that is pulled along x or z. */
const has = (p, q) => {
  const s = span(p); if (q.some((v, i) => v <= s[i][0] || v >= s[i][1])) return false; if (p.kind === 'box') return true;
  const ends = i => p.points.every(v => s[i].some(e => Math.abs(v[i] - e) < 1e-9)), u = ends(2) ? 0 : ends(0) ? 2 : assert.fail(`${p.name} is not a pulled outline`);
  const pts = p.points.map(v => [v[u], v[1]]), c = [q[u], q[1]];
  return pts.every(a => pts.every(b => { // inside a convex outline = on the good side of every edge of it
    const cross = v => (b[0] - a[0]) * (v[1] - a[1]) - (b[1] - a[1]) * (v[0] - a[0]);
    return Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9 || pts.some(v => cross(v) < -1e-9) || cross(c) > 0;
  }));
};
const hits = q => solid.filter(p => has(p, q)).map(p => p.name);

test('counts and order', () => {
  assert.equal(NODES.length, 54); NODES.forEach((n, i) => { assert.equal(n.i, i); assert.equal(i, (n.side === 'red' ? 27 : 0) + n.row * 9 + n.col); assert.equal(n.grid, Math.floor(n.col / 3)); });
  for (const side of ['blue', 'red']) { const c = k => NODES.filter(n => n.side === side && n.kind === k).length; assert.deepEqual([c('hybrid'), c('cone'), c('cube')], [9, 12, 6]); }
  for (let i = 0; i < 54; i += 9) for (let c = 1; c < 9; c++) assert.ok(NODES[i + c].at[2] > NODES[i + c - 1].at[2], 'columns go along +z');
  assert.deepEqual([SHELVES.length, CHUTES.length, MARKS.length, STATIONS.length], [4, 2, 8, 2]); for (const l of [SHELVES, CHUTES, MARKS]) l.forEach((o, i) => assert.equal(o.i, i));
  for (const s of [0, 4]) for (let i = 1; i < 4; i++) near(MARKS[s + i].at[2] - MARKS[s + i - 1].at[2], 48, 0.01, 'marks are 4 ft apart');
});

test('red is the mirror image of blue, with the same z', () => {
  const pair = (a, b) => { near(a.at[0], -b.at[0], 1e-9, 'x'); assert.deepEqual(a.at.slice(1), b.at.slice(1)); assert.deepEqual([a.side, b.side], ['blue', 'red']); };
  for (let i = 0; i < 27; i++) pair(NODES[i], NODES[i + 27]); for (let i = 0; i < 4; i++) pair(MARKS[i], MARKS[i + 4]); for (let i = 0; i < 2; i++) pair(SHELVES[i], SHELVES[i + 2]); pair(CHUTES[0], CHUTES[1]); pair(STATIONS[0], STATIONS[1]);
  const r = v => (Math.round(v * 1e6) / 1e6 + 0).toFixed(4), key = (p, k) => { const s = span(p); return [p.name, k < 0 ? { blue: 'red', red: 'blue' }[p.side] : p.side, ...[s[0][0] * k, s[0][1] * k].sort((a, b) => a - b).map(r), ...s[1].map(r), ...s[2].map(r)].join(); };
  assert.deepEqual(solid.map(p => key(p, 1)).sort(), solid.map(p => key(p, -1)).sort());
  for (const n of NODES) { assert.equal(Math.sign(n.at[0]), n.side === 'blue' ? -1 : 1); assert.equal(n.n[0], -Math.sign(n.at[0]), 'points to the robot'); }
});

test('the grids have the sizes of the manual (5.5)', () => {
  for (const n of NODES) {
    const d = Math.abs(n.at[0]) - FRONT; // from the front face to the wall
    if (n.kind === 'cone') { near(d, [0, 22.75, 39.75][n.row], 0.1, 'pole from the front'); assert.equal(n.at[1], [0, 34, 46][n.row]); }
    if (n.kind === 'cube') { near(d - n.half[0], [0, 14.25, 31.625][n.row], 0.2, 'front of the cube node'); near(n.at[1] + 3, [0, 23.5, 35.5][n.row], 0.01, 'top of the cube node wall'); near(n.half[0] * 2, 17, 0.01, 'deep'); near(n.half[1] * 2, 18.25, 0.01, 'wide'); }
    if (n.kind === 'hybrid') { near(d - n.half[0], 0, 0.1, 'hybrid starts at the front'); near(n.half[1] * 2, n.col % 8 ? 18.5 : 25.75, 0.01, 'hybrid wide'); }
  }
  const poles = solid.filter(p => p.name === 'pole'); assert.equal(poles.length, 24);
  for (const n of NODES.filter(n => n.kind === 'cone')) assert.ok(poles.some(p => p.x0 < n.at[0] && p.x1 > n.at[0] && p.z0 < n.at[2] && p.z1 > n.at[2] && p.y1 === n.at[1]), `a pole below node ${n.i}`);
  const d = solid.filter(p => p.name === 'grid divider' && p.side === 'blue'); assert.equal(d.length, 10); near(d.at(-1).z1 - d[0].z0, 216.5, 0.5, 'width of the grids'); for (const p of d) near(p.y1, 5, 0.15, 'dividers');
  const row = NODES.slice(0, 9); d.forEach((p, i) => { if (i) { near(p.z0 - d[i - 1].z1, row[i - 1].half[1] * 2, 0.15, 'free between dividers'); near((p.z0 + d[i - 1].z1) / 2, row[i - 1].at[2], 0.15, 'node in the middle'); } });
  const plate = solid.find(p => p.name === 'grid').points, [a, b] = [plate[4], plate[6]]; near(Math.atan2(b[1] - a[1], a[0] - b[0]) * 180 / Math.PI, 35, 0.5, 'plate below the cones');
});

test('substations, charge stations, marks and zones have the sizes of the manual (5.2 to 5.6)', () => {
  for (const s of SHELVES) { near(s.at[1], 37.375, 0.2, 'shelf'); near(Math.abs(s.in - s.at[2]), 32.125, 0.01, 'way of the shelf'); assert.ok(HALF_L - Math.abs(s.at[0]) < 14 && Math.sign(s.at[0]) === (s.side === 'blue' ? 1 : -1)); assert.ok(inside('loading', s.side, s.at[0], s.at[2])); assert.deepEqual(s.half, [6.5, 7]); }
  for (const c of CHUTES) { near(c.at[1], 27.125, 0.05, 'chute'); near(-c.at[2] - HALF_W, 3.125, 0.15, 'behind the guardrail'); assert.equal(Math.sign(c.at[0]), c.side === 'blue' ? 1 : -1); }
  for (const s of STATIONS) {
    near(FRONT - Math.abs(s.at[0]), 98.625, 0.2, 'station from the grid'); near(s.toe * 2, 76.125, 0.1, 'deep'); near(s.guard.z[1] * 2, 97.25, 0.05, 'wide'); assert.ok(inside('community', s.side, s.at[0], s.at[2]));
    const [hx, hy] = s.hinge, [fx, fy] = s.foot; near(Math.atan2(hy - fy, fx - hx) * 180 / Math.PI, s.angles.level, 1.5, 'ramp'); near(Math.hypot(hy - fy, fx - hx), s.ramp, 0.5, 'ramp length');
    const t = s.most * Math.PI / 180, [px, py] = s.pivot; near(py + (s.half[0] + px) * Math.sin(t) + (s.top - py) * Math.cos(t), s.highest, 0.15, 'highest edge, turned about the far hinge');
  }
  for (const m of MARKS) near(FRONT - Math.abs(m.at[0]), 224, 0.05, 'mark from the grid');
  near((MARKS[0].at[2] + MARKS[3].at[2]) / 2, STATIONS[0].at[2], 0.3, 'same middle');
  const edge = (zone, z) => { let d = 0; while (inside(zone, 'blue', zone === 'community' ? d - HALF_L : HALF_L - d, z)) d += 0.05; return d; };
  near(edge('community', 50), 193.25, 0.3, 'community'); near(edge('community', -30), 132.375, 0.3, 'community, narrow'); near(edge('loading', -140), 264.25, 0.3, 'loading zone'); near(edge('loading', -80), 132.25, 0.3, 'loading zone, narrow');
  assert.ok(!inside('community', 'blue', 200, 50) && inside('community', 'red', 200, 50) && !inside('loading', 'red', 200, -80) && inside('loading', 'red', -200, -80));
  near(WALL.mid, 49.6, 2, 'driver stations behind the grids'); assert.ok(WALL.mid + WALL.wide * 1.5 < HALF_W && WALL.mid - WALL.wide * 1.5 > WALL.substation[1] - 1);
});

test('nothing solid is where a piece rests, and the floor is free', () => {
  for (const n of NODES) {
    const [x, y, z] = n.at;
    if (n.kind === 'cone') { assert.deepEqual(hits([x, y + 0.1, z]), []); assert.deepEqual(hits([x, y - 0.5, z]), ['pole']); for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) assert.deepEqual(hits([x + dx, y - 1, z + dz]), [], `beside pole ${n.i}`); } // the plate of the barrier, 5/16 thick, reaches into the first hybrid node, also in the CAD
    else for (const dx of [-0.95, 0, 0.95]) for (const dz of [-0.95, 0, 0.95]) for (const h of [0.05, 2, 4.75, 9]) assert.deepEqual(hits([x + dx * n.half[0], y + h, z + dz * n.half[1]]).filter(k => k !== 'barrier base'), [], `node ${n.i} ${dx} ${dz} ${h}`);
    if (n.kind === 'cube') assert.ok(hits([x, y - 0.1, z]).includes('cube shelf'));
  }
  for (const s of SHELVES) { assert.deepEqual(hits([s.at[0], s.at[1] + 0.1, s.at[2]]), []); assert.deepEqual(hits([s.at[0], s.at[1] - 0.1, s.at[2]]), ['double substation']); }
  for (const c of CHUTES) for (const t of [0.1, 0.5, 0.9]) assert.deepEqual(hits([c.at[0], c.at[1] + t * c.tall, c.at[2]]), []);
  for (const m of MARKS) for (const dx of [-8, 0, 8]) for (const dz of [-8, 0, 8]) assert.deepEqual(hits([m.at[0] + dx, 0.05, m.at[2] + dz]), []);
  for (const s of STATIONS) for (let x = -38; x <= 38; x += 4) for (let z = -48; z <= 48; z += 4) assert.deepEqual(hits([s.at[0] + x, 1, s.at[2] + z]), [], 'below the charge station');
});

test('few and simple shapes', () => {
  assert.ok(solid.length < 160, `${solid.length} solids`);
  for (const p of solid) { const s = span(p); assert.ok(s.every(([a, b]) => b > a && Number.isFinite(b - a)), p.name); if (p.kind === 'hull') assert.ok(p.points.length <= 12, p.name); }
});

test('the picture (data/field.json) stands in the same place as the shapes', () => {
  const text = readFileSync(new URL('../data/field.json', import.meta.url), 'utf8'), { groups } = JSON.parse(text); assert.ok(text.length < 1.5e6, 'small file');
  const size = name => { const b = Buffer.from(groups[name], 'base64'), lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; assert.equal(b.length % 18, 0, 'whole triangles'); for (let i = 0; i < b.length; i += 2) { const v = b.readInt16LE(i) / 50.8, a = (i / 2) % 3; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } return [lo, hi]; };
  const at = (name, want) => { const s = size(name).flat(); want.forEach((v, i) => v === null || near(s[i], v, 0.35, `${name} ${i}`)); };
  at('toy:cone', [-4.19, -6.4, -4.19, 4.19, 6.4, 4.19]); at('toy:cube', [-4.75, -4.75, -4.75, 4.75, 4.75, 4.75]);
  at('deck:top', [-24, null, -48, 24, 0.05, 48]); at('ramp', [0.16, -8.5, -48, 12.85, null, 48]); at('shelf', [null, null, -7, 6.5, null, 7]);
  at('team', [-320.4, 0.8, -58.5, -287.4, 24, 157.7]); at('black', [null, 0, null, null, NODES[18].at[1], null]);
  for (const k in groups) if (!/^(toy|deck|ramp|shelf)/.test(k)) assert.ok(size(k)[1][0] < 36.5, `${k}: only the blue end`); // one piece of the guardrail lies over the middle line
});
