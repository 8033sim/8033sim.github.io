// Simple blocks for the robot designs. Inches and degrees in robot axes: x forward, y up, z right. All places are for the robot with every joint at 0.
// A block: { body, color, size: [x, y, z] | r + long + along, at: middle, turn: degrees about z, hub: true if it may sit inside its neighbor (axles) }
export const box = (body, color, size, at, more) => ({ body, color, size, at, turn: 0, ...more });
/** A round part: along 'x', 'y' or 'z'. */
export const rod = (body, color, r, long, at, along = 'z', more) => ({ body, color, r, long, at, along, turn: 0, ...more });
/** A tube from [x, y] to [x, y] at the place z. high: its size in the side view, wide: its size along z. */
export const tube = (body, color, [x0, y0], [x1, y1], z, high = 2, wide = 1, more) => box(body, color, [Math.hypot(x1 - x0, y1 - y0), high, wide], [(x0 + x1) / 2, (y0 + y1) / 2, z], { turn: Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI, ...more });
export const pair = f => [f(1), f(-1)];
/** Frame of 2 x 1 tube, belly pan, battery and electronics. No wheels and no bumpers: the sim draws them. */
export const chassis = (l, w, color, battery = [-l / 2 + 4.5, 6.2, 0]) => [
  ...pair(s => box('base', color, [l, 2, 1], [0, 3.5, s * (w / 2 - 0.5)])), ...pair(s => box('base', color, [1, 2, w - 2], [s * (l / 2 - 0.5), 3.5, 0])),
  box('base', '#c4cbcf', [l - 2, 0.25, w - 2], [0, 2.7, 0]), box('base', '#23292d', [3.1, 6.6, 7.1], battery)];

/** The 8 corners or the ring of points of a block, at zero, and its triangles. */
export function solid(b) {
  if (b.p) return { p: b.p, t: [] }; // a converted part: its picture comes from the real solid
  const c = Math.cos(b.turn * Math.PI / 180), s = Math.sin(b.turn * Math.PI / 180), put = ([x, y, z]) => [b.at[0] + x * c - y * s, b.at[1] + x * s + y * c, b.at[2] + z]; let p, t;
  if (b.size) {
    const [x, y, z] = b.size.map(v => v / 2); p = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
    t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 6, 2], [3, 7, 6], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]];
  } else {
    const n = 18, h = b.long / 2, ring = Array.from({ length: n }, (_, i) => [b.r * Math.cos(i * 2 * Math.PI / n), b.r * Math.sin(i * 2 * Math.PI / n)]), to = { z: (u, v, w) => [u, v, w], x: (u, v, w) => [w, u, v], y: (u, v, w) => [v, w, u] }[b.along];
    p = [...ring.map(([u, v]) => to(u, v, -h)), ...ring.map(([u, v]) => to(u, v, h))]; t = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push([i, j, n + j], [i, n + j, n + i]); if (i > 1) t.push([0, i, i - 1], [n, n + i - 1, n + i]); }
  }
  return { p: p.map(put), t };
}
