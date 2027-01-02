// The flip of the view behind the robot: the sticks follow the picture, and nothing jumps while a key is down.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Turnable } from '../src/view.js';
test('the sticks follow the view', () => { const v = new Turnable(); assert.equal(v.stick(1, 0), 1); v.flip(); assert.ok(v.back); assert.equal(v.stick(1, 0), -1); v.flip(); assert.ok(!v.back); assert.equal(v.stick(1, 0), 1); });
test('a flip while driving keeps the way until the stick is let go or moved', () => {
  const v = new Turnable(); v.flip(1, 0); assert.ok(v.back); assert.equal(v.stick(1, 0), 1); assert.equal(v.stick(0.5, 0.1), 1); assert.equal(v.stick(0, 0), -1); assert.equal(v.stick(1, 0), -1);
  v.flip(1, 0); assert.equal(v.stick(1, 0), -1); assert.equal(v.stick(0, 1), 1, 'another direction counts in the new view'); assert.equal(v.stick(1, 0), 1);
  v.flip(1, 0); v.flip(1, 0); assert.equal(v.stick(1, 0), 1, 'twice is as before'); assert.equal(v.stick(0, 0), 1);
});
test('left and right change with the view, but not under a held button', () => {
  const v = new Turnable(true); assert.equal(v.align('left'), 'left'); v.flip(); assert.equal(v.align('left'), 'left'); assert.equal(v.align(null), null); assert.equal(v.align('left'), 'right'); assert.equal(v.align('right'), 'left');
  const o = new Turnable(); o.flip(); assert.equal(o.align('left'), 'left', '2019: left is what somebody sees who looks at the rocket');
});
