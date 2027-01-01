// Gamepad and keyboard. Gives one command: x (away from the driver), y (to the right), turn (left is positive).
const held = new Set(), taps = {}; let driving = () => true;
export const onTap = (code, f) => { taps[code] = f; };
/** While a menu is open, the keys keep their normal work on its buttons. */
export const whileDriving = f => { driving = f; };
addEventListener('keydown', e => {
  if (e.key === 'Meta') held.clear(); // a Mac does not report the release of other keys while Cmd is down
  if (e.metaKey || e.ctrlKey || e.altKey || /^(SELECT|TEXTAREA|INPUT)$/.test(e.target.tagName) && e.code !== 'Escape') return;
  if (driving() && /^(Arrow|Space)/.test(e.code) || e.code === 'Escape') e.preventDefault();
  if (!e.repeat) { byPad = false; held.add(e.code); taps[e.code]?.(e); }
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

const shape = (v, curve) => { const a = Math.max(0, (Math.abs(v) - 0.08) / 0.92); return Math.sign(v) * a ** curve; };
const stick = (x, y, curve) => { const r = Math.min(1, Math.hypot(x, y)), s = r > 0.08 ? ((r - 0.08) / 0.92) ** curve / r : 0; return [x * s, y * s]; };
// What each one does is in main.js. On the pages the D-pad and the left stick move the highlight, see menu.js
const BUTTONS = { 0: 'PadA', 1: 'PadB', 2: 'PadX', 3: 'PadY', 4: 'PadL', 5: 'PadR', 7: 'PadScore', 8: 'PadBack', 9: 'PadStart', 10: 'PadSlow', 11: 'PadCamera', 12: 'PadUp', 13: 'PadDown', 14: 'PadLeft', 15: 'PadRight' };
let before = [], down = 0, last = null, byPad = false; // the controller that was used last drives, if there are two
export function read(curve) {
  const k = (...c) => c.some(v => held.has(v)) ? 1 : 0;
  let x = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), y = k('KeyD') - k('KeyA'), turn = k('KeyJ', 'ArrowLeft') - k('KeyL', 'ArrowRight');
  const n = Math.hypot(x, y); if (n > 1) x /= n, y /= n;
  let intake = !!k('ShiftLeft', 'ShiftRight', 'KeyF'), left = !!k('KeyQ'), right = !!k('KeyE'), climb = !!k('KeyC'), spin = k('KeyJ') - k('KeyL'), pad = null, nav = null;
  const pads = [...navigator.getGamepads?.() ?? []].filter(p => p?.connected), busy = p => p.buttons.some(b => b.pressed), mine = p => p.index === last; pad = pads.find(p => mine(p) && busy(p)) ?? pads.find(busy) ?? pads.find(mine) ?? pads[0] ?? null;
  if (pad && pad.index !== last) { last = pad.index; before = []; }
  if (pad) {
    const [sx, sy] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, curve), r = shape(pad.axes[2] ?? 0, curve);
    if (Math.hypot(sx, sy) > 0) x = -sy, y = sx;
    if (r) turn = -r;
    left ||= !!pad.buttons[4]?.pressed; right ||= !!pad.buttons[5]?.pressed; intake ||= pad.buttons[6]?.value > 0.4 || !!pad.buttons[6]?.pressed;
    if (!pad.buttons[14]?.pressed) down = 0; else if (!down) down = performance.now(); climb ||= down > 0 && performance.now() - down > 250; // a short press stows the arm
    const now = pad.buttons.map(b => b.pressed), used = now.some((b, i) => b && !before[i]), old = before; before = now; if (used || sx || sy || r || intake && !k('ShiftLeft', 'ShiftRight', 'KeyF')) byPad = true;
    if (!driving()) { const d = i => now[i] ? 1 : 0, [mx, my] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 1), dx = d(15) - d(14), dy = d(13) - d(12); nav = { x: dx || (dy ? 0 : mx), y: dy || (dx ? 0 : my), rx: r, ry: shape(pad.axes[3] ?? 0, 1), used }; }
    for (const i in BUTTONS) if (now[i] && !old[i]) taps[BUTTONS[i]]?.({ pad: true });
  }
  return { x, y, turn, spin, nav, intake, climb, align: left ? 'left' : right ? 'right' : null, pad: pad ? { name: pad.id.replace(/\s*\(.*$/, ''), standard: pad.mapping === 'standard', rumble: !!pad.vibrationActuator?.playEffect } : null };
}
/** Shakes the controller. power: 0 to 1. Only while somebody drives with it, a controller on the table stays quiet. always: to try it out in the settings. */
export function rumble(power, always = false) {
  const pad = [...navigator.getGamepads?.() ?? []].find(p => p?.connected && p.index === last); if (!pad || !byPad && !always) return;
  pad.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration: 220, strongMagnitude: power, weakMagnitude: power })?.catch?.(() => {}); // the browser may refuse, for example in a hidden tab
}
