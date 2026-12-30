// Gamepad and keyboard. Gives one command: x (away from the driver), y (to the right), turn (left is positive).
const held = new Set(), taps = {}; let driving = () => true;
export const onTap = (code, f) => { taps[code] = f; };
/** While a menu is open, the keys keep their normal work on its buttons. */
export const whileDriving = f => { driving = f; };
addEventListener('keydown', e => {
  if (e.key === 'Meta') held.clear(); // a Mac does not report the release of other keys while Cmd is down
  if (e.metaKey || e.ctrlKey || e.altKey || /^(SELECT|TEXTAREA|INPUT)$/.test(e.target.tagName) && e.code !== 'Escape') return;
  if (driving() && /^(Arrow|Space)/.test(e.code) || e.code === 'Escape') e.preventDefault();
  if (!e.repeat) { held.add(e.code); taps[e.code]?.(e); }
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

const shape = (v, curve) => { const a = Math.max(0, (Math.abs(v) - 0.08) / 0.92); return Math.sign(v) * a ** curve; };
const stick = (x, y, curve) => { const r = Math.min(1, Math.hypot(x, y)), s = r > 0.08 ? ((r - 0.08) / 0.92) ** curve / r : 0; return [x * s, y * s]; };
// A B X Y: where to score. LB RB: auto align (held). Back: settings, Start: reset. D-pad: up camera, right loading station, down tank gear, left stow. Left stick press: slow
const BUTTONS = { 0: 'PadA', 1: 'PadB', 2: 'PadX', 3: 'PadY', 7: 'PadScore', 8: 'PadBack', 9: 'PadStart', 10: 'PadSlow', 12: 'PadUp', 13: 'PadDown', 14: 'PadLeft', 15: 'PadRight' };
let before = [];
export function read(curve) {
  const k = (...c) => c.some(v => held.has(v)) ? 1 : 0;
  let x = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), y = k('KeyD') - k('KeyA'), turn = k('KeyJ', 'ArrowLeft') - k('KeyL', 'ArrowRight');
  const n = Math.hypot(x, y); if (n > 1) x /= n, y /= n;
  let intake = !!k('ShiftLeft', 'ShiftRight', 'KeyF'), left = !!k('KeyQ'), right = !!k('KeyE'), spin = k('KeyJ') - k('KeyL'), pad = null;
  for (const p of navigator.getGamepads?.() ?? []) if (p?.connected) { pad = p; break; }
  if (pad) {
    const [sx, sy] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, curve), r = shape(pad.axes[2] ?? 0, curve);
    if (Math.hypot(sx, sy) > 0) x = -sy, y = sx;
    if (r) turn = spin = -r;
    left ||= !!pad.buttons[4]?.pressed; right ||= !!pad.buttons[5]?.pressed; intake ||= pad.buttons[6]?.value > 0.4 || !!pad.buttons[6]?.pressed;
    const now = pad.buttons.map(b => b.pressed);
    for (const i in BUTTONS) if (now[i] && !before[i]) taps[BUTTONS[i]]?.({ pad: true });
    before = now;
  }
  return { x, y, turn, spin, intake, align: left ? 'left' : right ? 'right' : null, pad: pad ? { name: pad.id.replace(/\s*\(.*$/, ''), standard: pad.mapping === 'standard' } : null };
}
