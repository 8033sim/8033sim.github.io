// The 2D field of the waiting room: drag the robot to its starting spot.
import { fieldPieces, HALF_L, HALF_W } from '#game/field.js';
import { ROBOT } from './drive.js';

/** The normal spot in front of a driver station: inches from the own wall, inches to the right of the drivers, degrees to the left. */
export const home = station => ({ d: 67.5, z: (station - 2) * 45, turn: 0 });
export const SPOT = home(2);
/** Do two robots (x, z, heading) touch? 1 in of air counts as touching. */
export function clash(a, sizeA, b, sizeB) {
  const box = (p, s) => { const c = Math.cos(p.heading), n = Math.sin(p.heading), l = s.l / 2 + ROBOT.bumper + 0.5, w = s.w / 2 + ROBOT.bumper + 0.5; return { p, f: [c, -n], r: [n, c], l, w }; }, A = box(a, sizeA), B = box(b, sizeB), d = [b.x - a.x, b.z - a.z], dot = (u, v) => u[0] * v[0] + u[1] * v[1];
  return [A.f, A.r, B.f, B.r].every(u => Math.abs(dot(d, u)) < [A, B].reduce((s, q) => s + q.l * Math.abs(dot(q.f, u)) + q.w * Math.abs(dot(q.r, u)), 0));
}
/** Where a spot is on the field (inches, radians). The red side is the blue side turned half a turn. */
export const place = (spot, side) => { const k = side === 'blue' ? 1 : -1; return { x: k * (spot.d - HALF_L), z: k * spot.z, heading: (k > 0 ? 0 : Math.PI) + spot.turn * Math.PI / 180 }; };
/** Points under the bumpers. */
export function under({ x, z, heading }, size) {
  const a = size.l / 2 + ROBOT.bumper, b = size.w / 2 + ROBOT.bumper, c = Math.cos(heading), s = Math.sin(heading), out = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const f = i / 3 * a, r = j / 3 * b; out.push([x + f * c + r * s, z - f * s + r * c]); }
  return out;
}
/** ground(x, z): height of the field in inches. Gives the height for the robot, or null if it does not fit. legal: a real match starts on the HAB platform (G1). */
export function fits(spot, side, size, ground) {
  const p = place(spot, side), k = side === 'blue' ? 1 : -1, pts = under(p, size); let low = 99, high = -99;
  for (const [x, z] of pts) {
    if (x * k > -9 || Math.abs(x) > HALF_L - 0.3 || Math.abs(z) > HALF_W - 0.3) return null; // the own half
    if (Math.abs(x) > HALF_L - 47 && Math.abs(z) > 63.5 && Math.abs(z) < 90) return null; // the depot with its cargo
    const y = ground(x, z); low = Math.min(low, y); high = Math.max(high, y);
  }
  return high > 23 || high - low > 3.6 ? null : { ...p, y: high, legal: low > 0.1 };
}

const NS = 'http://www.w3.org/2000/svg', el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };
export function plan(svg, { get, set, check }) {
  svg.setAttribute('viewBox', '-346 -172 692 344');
  const C = { blue: '#4688f4', red: '#f04e4c' }, poly = pts => pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  el('rect', { x: -HALF_L, y: -HALF_W, width: HALF_L * 2, height: HALF_W * 2, fill: '#07181d' }, svg);
  for (const [x, c] of [[-HALF_L, C.blue], [9, C.red]]) el('rect', { x, y: -HALF_W, width: HALF_L - 9, height: HALF_W * 2, fill: c, opacity: 0.06 }, svg);
  const around = pts => { // outline of the points: the smallest round trip
    const s = [...new Set(pts.map(p => p.join()))].map(p => p.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = l => { const h = []; for (const p of l) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    return [...half(s), ...half(s.reverse())];
  };
  const LOOK = [[/^HAB level 1/, 0.22], [/^HAB level 2/, 0.42], [/^HAB level 3/, 0.68], [/^depot rail/, 0.9], [/^cargo ship$/, 0.55], [/^rocket$/, 0.6], [/^rocket back/, 0.3]];
  for (const p of fieldPieces()) {
    if (p.kind === 'tape') { el('line', { x1: p.from[0], y1: p.from[1], x2: p.to[0], y2: p.to[1], stroke: p.color === 'team' ? C[p.side] : p.color === 'black' ? '#42565b' : '#cfd6da', 'stroke-width': 2, opacity: p.color === 'white' ? 0.65 : 1 }, svg); continue; }
    const look = LOOK.find(l => l[0].test(p.name ?? '')); if (!look) continue;
    const pts = p.kind === 'box' ? [[p.x0, p.z0], [p.x1, p.z0], [p.x1, p.z1], [p.x0, p.z1]] : around(p.points.map(v => [v[0], v[2]])); el('polygon', { points: poly(pts), fill: C[p.side], 'fill-opacity': look[1], stroke: C[p.side], 'stroke-width': 1.2 }, svg);
  }
  for (const k of [-1, 1]) for (const s of [-1, 1]) { for (const [d, z] of [[6.8, 70.6], [16.8, 79.2], [26.9, 70.6], [37, 79.2]]) el('circle', { cx: k * (HALF_L - d), cy: s * z, r: 5.6, fill: '#ef7d2a' }, svg); el('rect', { x: k * (HALF_L + 5) - 5, y: s * 135.1 - 18, width: 10, height: 36, rx: 2, fill: '#f2c318' }, svg); }
  el('rect', { x: -HALF_L, y: -HALF_W, width: HALF_L * 2, height: HALF_W * 2, fill: 'none', stroke: '#d9dccf', 'stroke-width': 1.6 }, svg);
  const names = {}; for (const [side, k] of [['blue', -1], ['red', 1]]) for (const n of [1, 2, 3]) { const y = -k * (2 - n) * 72, g = el('g', {}, svg), r = el('rect', { x: k * (HALF_L + 9) - 8, y: y - 31, width: 16, height: 62, rx: 3 }, g), t = el('text', { x: k * (HALF_L + 9), y: y + 4.5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700 }, g); t.textContent = n; names[side + n] = { r, t }; }
  const rest = el('g', { opacity: 0.62 }, svg), bot = el('g', { class: 'bot' }, svg), frame = el('rect', { rx: 4, 'stroke-width': 1.6 }, bot), nose = el('polygon', { fill: '#8ad2df' }, bot), label = el('text', { 'text-anchor': 'middle', 'font-size': 11, fill: '#04161a' }, bot);
  const draw = () => {
    const { spot, side, size, team, station, others = [] } = get(), p = place(spot, side), l = size.l + 6.5, w = size.w + 6.5;
    rest.textContent = ''; for (const o of others) { const q = place(o.spot, o.side), a = o.size.l + 6.5, b = o.size.w + 6.5, g = el('g', { transform: `translate(${q.x} ${q.z})` }, rest); el('rect', { x: -a / 2, y: -b / 2, width: a, height: b, rx: 4, fill: C[o.side], transform: `rotate(${-q.heading * 180 / Math.PI})` }, g); el('text', { 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#ffffff', y: 4 }, g).textContent = o.team; }
    bot.setAttribute('transform', `translate(${p.x} ${p.z})`); for (const [k, v] of Object.entries({ x: -l / 2, y: -w / 2, width: l, height: w, fill: C[side], stroke: '#ffffff', transform: `rotate(${-p.heading * 180 / Math.PI})` })) frame.setAttribute(k, v);
    nose.setAttribute('points', `${l / 2 + 3},-6 ${l / 2 + 11},0 ${l / 2 + 3},6`); nose.setAttribute('transform', `rotate(${-p.heading * 180 / Math.PI})`); label.textContent = team; label.setAttribute('y', 4);
    for (const k in names) { const on = k === side + station || others.some(o => k === o.side + o.station); names[k].r.setAttribute('fill', on ? C[k.slice(0, -1)] : '#122a31'); names[k].t.setAttribute('fill', on ? '#ffffff' : '#6f8589'); }
  };
  /** Moves the robot if it fits there. Next to an obstacle it slides along. */
  const move = (d, z, turn = get().spot.turn) => { const old = get().spot; for (const s of [{ d, z, turn }, { d, z: old.z, turn }, { d: old.d, z, turn }]) if (check(s)) { set(s); draw(); return true; } return false; };
  const at = e => { const m = svg.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m), k = get().side === 'blue' ? 1 : -1; return [HALF_L + k * p.x, k * p.y]; };
  let grab = null;
  svg.addEventListener('pointerdown', e => { const [d, z] = at(e), s = get().spot; if (Math.hypot(d - s.d, z - s.z) < 30) grab = [d - s.d, z - s.z]; else { grab = [0, 0]; move(d, z); } svg.setPointerCapture(e.pointerId); e.preventDefault(); });
  svg.addEventListener('pointermove', e => { if (grab) { const [d, z] = at(e); move(d - grab[0], z - grab[1]); } });
  for (const n of ['pointerup', 'pointercancel']) svg.addEventListener(n, () => { grab = null; });
  return { draw, move, turn: a => { const s = get().spot; move(s.d, s.z, ((s.turn + a + 540) % 360) - 180); } };
}
