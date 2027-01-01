// The arm of a ported robot: joints, and blocks that hang on each other. PORTING.md explains the file that it comes from.
// Inches and degrees in robot axes: x forward, y up, z right. No graphics and no physics here.
export { NAMES, AIMS } from '#game/poses.js';
const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Turns v by a degrees about the axis n (length 1). */
const spin = (v, n, a) => { const c = Math.cos(a * D), s = Math.sin(a * D), k = dot(n, v) * (1 - c), x = cross(n, v); return v.map((q, i) => q * c + x[i] * s + n[i] * k); };

/** The value of every joint. at: values of the driven joints by name. The others follow them. Joints that only work in the climb rest. */
export function values(rig, at) {
  const v = { ...rig.rest, ...at }; for (const f of rig.follow) { if (f.name in at) continue; let s = f.plus; for (const k in f.of) s += f.of[k] * v[k]; v[f.name] = clamp(s, f.range[0], f.range[1]); } return v;
}
/** Where a point p of a block is, and where a direction d points. */
export function carry(rig, body, v, p, d) {
  while (body !== 'base') { const b = rig.bodies[body], a = v[b.joint] ?? 0; if (b.slide) p = p.map((q, i) => q + b.axis[i] * a); else { p = spin(p.map((q, i) => q - b.at[i]), b.axis, a).map((q, i) => q + b.at[i]); d = spin(d, b.axis, a); } body = b.on; }
  return { p, d };
}
/** Place and direction of a tool: 'cargo', 'panel' or 'floor'. back: a tray that is open at both ends throws the other way. */
export function tool(rig, name, at, back = false) { const t = rig.tools[name]; if (!t) return null; const v = values(rig, at), out = carry(rig, t.body, v, t.at, back ? t.way.map(q => -q) : t.way); if (t.up) out.up = carry(rig, t.body, v, t.at, t.up).d; return out; } // up: from the base of a cone to its tip
/** Goals that the joints may have now: a joint with a rule passes its zone only while other joints are in their range. to: what the pose wants. A rule with `when` counts only on the way to poses with these joint values, and it does not move a joint that waits. */
export function allowed(rig, now, to) {
  const out = { ...to }, held = {};
  for (const r of rig.rules) {
    if (r.when && !Object.entries(r.when).every(([k, [x, y]]) => to[k] >= x && to[k] <= y)) continue;
    const [lo, hi] = r.between, a = now[r.joint], b = to[r.joint], inside = a > lo && a < hi; if (!inside && (a <= lo ? b <= lo : b >= hi)) continue;
    let free = true; for (const k in r.needs) { const [x, y] = r.needs[k]; if (!(r.when && k in held)) out[k] = clamp(to[k], x, y); if (now[k] < x - 0.3 || now[k] > y + 0.3) free = false; }
    if (!free) out[r.joint] = held[r.joint] = inside ? a : a <= lo ? lo : hi;
  }
  return out;
}
