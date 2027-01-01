// The controller shakes once for every game piece that the robot takes, and not for the one that it starts with.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Party, player } from './players.js'; import { GAME } from '#game/ui.js'; import { ROBOTS } from '#game/robots.js';
const drive = GAME.id === '2023' ? (await import('../games/2023/test/drivers.js')).driver : player, robots = GAME.id === '2023' ? [0, 1, 2, 3].map(i => ROBOTS[i % ROBOTS.length].id) : ['1323', '254', '971', '2910'];
const on = {}, hits = []; globalThis.addEventListener = (k, f) => { on[k] = f; };
const pad = { index: 0, connected: true, id: 'Pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), vibrationActuator: { playEffect: (kind, o) => { hits.push([kind, o.strongMagnitude, o.weakMagnitude]); return Promise.reject(new Error('no')); } } };
let pads = [null, pad]; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const { read, rumble } = await import('../src/input.js');

test('only the controller that drives shakes, as strong as the setting', () => {
  rumble(0.6, true); assert.equal(hits.length, 0, 'no controller read yet'); assert.ok(read(1).pad.rumble); rumble(0.6); assert.equal(hits.length, 0, 'it lies on the table');
  rumble(0.3, true); assert.deepEqual(hits.pop(), ['dual-rumble', 0.3, 0.3]); pad.buttons[6].value = 1; assert.ok(read(1).intake); rumble(0.6); assert.deepEqual(hits.pop(), ['dual-rumble', 0.6, 0.6]);
  pad.buttons[6].value = 0; on.keydown({ code: 'KeyF', key: 'f', target: { tagName: 'BODY' } }); assert.ok(read(1).intake); rumble(0.6); assert.equal(hits.length, 0, 'the keyboard drives'); on.keyup({ code: 'KeyF' });
  pad.axes[0] = 0.9; read(1); rumble(1); assert.equal(hits.length, 1); hits.length = 0; pad.axes[0] = 0;
  const actuator = pad.vibrationActuator; delete pad.vibrationActuator; assert.ok(!read(1).pad.rumble); rumble(1, true); pad.vibrationActuator = actuator; pads = []; assert.equal(read(1).pad, null); rumble(1, true); assert.equal(hits.length, 0);
});
for (const delay of [10, 80]) test(`online it shakes as often as the server gives a piece, with a delay of ${delay * 2} ms`, () => {
  const p = new Party(4), brains = new Map(); p.run(0.05); robots.forEach((r, i) => { p.add(r, { delay, jitter: 10, code: i ? p.room.code : undefined }); p.run(0.5); }); p.bots[0].say({ k: 'start' });
  const seen = new Map(), count = (key, g) => { const s = seen.get(key) ?? seen.set(key, { last: null, n: 0 }).get(key); if (g.caught !== s.last) { s.last = g.caught; if (g.caught) s.n++; } return s.n; };
  const watch = () => { for (const b of p.bots) if (b.mirror) count('b' + b.game.id, b.game); for (const g of p.room.f?.robots ?? []) count('s' + g.id, g); };
  p.run(3, () => ({}), watch); for (const [k, s] of seen) assert.equal(s.n, 0, `${k}: nothing at the start`);
  p.run(22, (b, t) => { if (!brains.has(b)) brains.set(b, drive({ first: p.bots.indexOf(b) >> 1 })); return brains.get(b)(b, t); }, watch); p.run(1, () => ({}), watch);
  const mine = p.bots.map(b => seen.get('b' + b.game.id).n), real = p.bots.map(b => seen.get('s' + b.game.id).n); console.log(`   shakes ${mine}, pieces ${real}`); assert.ok(real.reduce((a, b) => a + b) >= 4); assert.deepEqual(mine, real);
});
