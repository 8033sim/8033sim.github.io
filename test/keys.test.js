// The page Keyboard must list exactly the keys that do something while driving.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { KEYS } from '../src/keys.js';
const src = f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'), NAMED = { '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight', Shift: 'ShiftLeft', 'R Shift': 'ShiftRight', Space: 'Space', Esc: 'Escape', '.': 'Period' };
test('the list of keys is complete and right', () => {
  const caps = KEYS.flatMap(([, rows]) => rows.flatMap(([, ...c]) => c.filter(v => v !== 'hold'))), listed = caps.map(c => NAMED[c] ?? (/\d/.test(c) ? 'Digit' : 'Key') + c).sort();
  assert.equal(new Set(listed).size, listed.length, 'a key does two things');
  const used = new Set(src('input.js').slice(src('input.js').indexOf('export function read')).match(/'(Key[A-Z]|Arrow\w+|Shift\w+|Space)'/g).map(s => s.slice(1, -1)));
  for (const [, codes, then] of src('main.js').matchAll(/tap\('([^']+)', (null)?/g)) if (!then) for (const c of codes.split(' ')) if (!c.startsWith('Pad')) used.add(c);
  assert.deepEqual([...used].sort(), listed);
});
