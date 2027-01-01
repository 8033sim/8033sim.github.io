// The points, with the examples of the manual.
import test from 'node:test'; import assert from 'node:assert/strict';
import { grids, links, station, coop, ranking, counts } from '../score.js';
const set = (low, mid, high) => [low, mid, high].flatMap(r => [...r].map(Number));
const best = row => { let most = 0; const go = (i, n) => { most = Math.max(most, n); for (let k = i; k < 7; k++) if (row[k] && row[k + 1] && row[k + 2]) go(k + 3, n + 1); }; go(0, 0); return most; }; // every way to lay the links

test('figure 6-2: four links', () => {
  const g = grids(set('111000111', '000011110', '111100000')); assert.equal(g.filled, 14); assert.deepEqual(g.links, [{ row: 0, col: 0 }, { row: 0, col: 6 }, { row: 1, col: 4 }, { row: 2, col: 0 }]); assert.equal(g.points, 6 * 2 + 4 * 3 + 4 * 5 + 4 * 5); assert.equal(g.charged, 0);
});
test('figure 6-3: a full set of grids with three supercharged nodes gives 9 points for them', () => {
  const n = set('211111112', '211111111', '111111111'), g = grids(n); assert.ok(g.full); assert.equal(g.charged, 3); assert.equal(g.points, 9 * 2 + 9 * 3 + 9 * 5 + 9 * 5 + 9); assert.equal(counts('cube', 'cone'), false); assert.equal(counts('hybrid', 'cone'), true); assert.equal(counts('cone', 'cube'), false);
  n[13] = 0; const less = grids(n); assert.equal(less.charged, 0); assert.equal(less.points, 90 - 3 + 8 * 5); // one node is empty: nothing is supercharged, and the middle row has two links left
});
test('the links are the best of every row that can exist', () => { for (let i = 0; i < 512; i++) { const row = [...Array(9).keys()].map(k => i >> k & 1), got = links(row); assert.equal(got.length, best(row), row.join('')); got.forEach((s, k) => { assert.ok(row[s] && row[s + 1] && row[s + 2]); if (k) assert.ok(s >= got[k - 1] + 3); }); } });
test('a link does not go over two rows', () => assert.equal(grids(set('000000011', '100000000', '000000000')).links.length, 0));
test('auto: 3, 4 and 6 points, and they stay with the node', () => {
  const early = []; early[0] = early[9] = early[18] = true; const n = Array(27).fill(0); n[0] = n[9] = n[18] = 1; assert.equal(grids(n, early).points, 13); assert.equal(grids(n).points, 10);
  n[18] = 0; assert.equal(grids(n, early).points, 7); n[18] = 1; assert.equal(grids(n, early).points, 13); n[18] = 2; assert.equal(grids(n, early).points, 13);
});
test('charge station', () => {
  const on = { on: true, docked: true, home: true }, half = { on: true, docked: false, home: true }, park = { on: false, docked: false, home: true }, away = { on: false, docked: false, home: false };
  assert.deepEqual(station([on, on, on], true).each, [10, 10, 10]); assert.deepEqual(station([on, on, park], false).each, [6, 6, 2]); assert.deepEqual(station([on, half, away], true).each, [6, 2, 0]); // one robot touches the carpet too: nobody is engaged
  assert.deepEqual(station([on, park], true), { each: [10, 2], total: 10, engaged: true }); assert.deepEqual(station([park], true), { each: [2], total: 0, engaged: false });
  assert.deepEqual(station([on, on, park], true, true).each, [12, 0, 0]); assert.deepEqual(station([park, on], false, true).each, [0, 8]);
});
test('ranking points', () => {
  const three = grids(set('000111000', '000000000', '000000000')), two = grids(set('000110000', '000000000', '111000111')); assert.equal(coop(three, three), true); assert.equal(coop(three, two), false);
  const r = (links, together, charge, mine, other) => ranking({ links, together, charge, mine, other }); assert.deepEqual(r(6, false, 26, 10, 5), { links: 1, station: 1, result: 2, total: 4 }); assert.equal(r(5, false, 25, 5, 5).total, 1); assert.equal(r(5, true, 0, 1, 5).total, 1); assert.equal(r(4, true, 12 + 10, 1, 5).total, 0);
});
