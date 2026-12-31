// The highlight on the pages goes to the button that a person would expect.
import test from 'node:test'; import assert from 'node:assert/strict'; import { next } from '../src/menu.js';
const box = (left, top, w, h, foot = false) => ({ left, top, right: left + w, bottom: top + h, foot });
test('a list goes up and down, and stops at the ends', () => { const l = [0, 1, 2].map(i => box(0, i * 50, 200, 40)); assert.equal(next(l, l[0], 0, 1), 1); assert.equal(next(l, l[2], 0, -1), 1); assert.equal(next(l, l[2], 0, 1), -1); assert.equal(next(l, l[1], 1, 0), -1); });
test('cards in rows', () => { const l = [0, 1, 2, 3, 4, 5].map(i => box(i % 3 * 110, Math.floor(i / 3) * 90, 100, 80)); assert.equal(next(l, l[0], 1, 0), 1); assert.equal(next(l, l[1], 0, 1), 4); assert.equal(next(l, l[5], 0, -1), 2); assert.equal(next(l, l[3], -1, 0), -1); });
test('the bottom buttons come after everything else, also when the page is longer than the window', () => {
  const l = [box(0, 100, 300, 40), box(0, 560, 300, 40), box(0, 900, 300, 40), box(0, 540, 100, 50, true), box(400, 540, 100, 50, true)];
  assert.equal(next(l, l[0], 0, 1), 1); assert.equal(next(l, l[1], 0, 1), 2); assert.equal(next(l, l[2], 0, 1), 3); assert.equal(next(l, l[3], 0, -1), 2); assert.equal(next(l, l[3], 1, 0), 4); assert.equal(next(l, l[1], 1, 0), -1);
});
