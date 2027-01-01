// The 2019 field: the collision shapes and the tape. The picture comes from FIRST's simplified field CAD (data/field.json).
// Axes: x along the field (blue wall at -x, red wall at +x), y up, z across. Inches here, the physics changes them to meters.
// Sizes: section 4 of the 2019 game manual, corrected with slices through the field CAD.
export const IN = 0.0254;
export const HALF_L = 325.3, HALF_W = 158.5; // inside faces of the alliance walls and of the guardrails in the CAD

const box = (x0, x1, y0, y1, z0, z1, name) => ({ kind: 'box', x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), name, solid: true });
const hull = (points, name) => ({ kind: 'hull', points, name, solid: true });
const prism = (outline, y0, y1, name) => hull(outline.flatMap(([x, z]) => [[x, y0, z], [x, y1, z]]), name);
const tape = (from, to, color, wide = 2) => ({ kind: 'tape', from, to, color, wide });

/** The blue half. The red half is the same, turned half a turn. */
function half() {
  const w = -HALF_L, at = d => w + d, out = [], deck = 64, ramp = 11.25;
  // HAB platform: level 1 with ramps on 3 sides, level 2 on both sides, level 3 in the middle
  out.push(hull([[48, 0, deck + ramp], [84 + ramp, 0, deck + ramp], [48, 3, deck], [84, 3, deck]].flatMap(([d, y, z]) => [[at(d), y, z], [at(d), y, -z]]), 'HAB level 1'));
  for (const s of [-1, 1]) out.push(box(w, at(48), 0, 9, s * 24, s * 64, 'HAB level 2'));
  out.push(box(w, at(48), 0, 22, -24, 24, 'HAB level 3'));
  for (const s of [-1, 1]) { // depots: low steel rails
    out.push(box(w, at(46.6), 0, 1.125, s * 85.75, s * 88.75, 'depot rail'), box(at(43.6), at(46.6), 0, 1.125, s * 64, s * 85.75, 'depot rail'));
  }
  out.push(box(w - 8, w, 0, 78, -108, 108, 'alliance wall'));
  for (const s of [-1, 1]) { // loading station: at the bottom a recess for the bumpers, 8 high and 5 1/8 deep
    out.push(box(w - 12, w, 8, 78, s * 108, s * (HALF_W + 4), 'loading station'), box(w - 12, w - 5.125, 0, 8, s * 108, s * (HALF_W + 4), 'loading station recess'));
    out.push(box(w - 12, w, 0, 8, s * 108, s * 112.5, 'loading station'));
    out.push(tape([w, s * 135.1], [w + 18, s * 135.1], 'white'));
  }
  // cargo ship: narrow base, wide body with a nose that tapers, narrow top
  const s0 = -9, s1 = -104.75, wide = 27.9, nose = 23, low = 22.75;
  out.push(box(0, s1 + 7.4, 0, 8, -low, low, 'cargo ship base'));
  out.push(prism([[0, wide], [-74.5, wide], [s1, nose], [s1, -nose], [-74.5, -wide], [0, -wide]], 8, 31.5, 'cargo ship'));
  out.push(box(0, -88, 31.5, 48, -11.5, 11.5, 'cargo ship nets'), box(0, s0, 31.5, 48, -19.5, 19.5, 'cargo ship end')); // the bays are open above the lip
  for (const s of [-1, 1]) for (const x of [-31, -52.7, -74.3]) out.push(box(x - 0.5, x + 0.5, 31.5, 45, s * 11.5, s * 19.5, 'bay divider'));
  out.push(box(-88, -96, 31.5, 45, -0.5, 0.5, 'bay divider'));
  for (const s of [-1, 1]) {
    for (const x of [-64.4, -42.6, -20.9]) out.push(tape([x, s * wide], [x, s * (wide + 18)], 'white'));
    out.push(tape([s1, s * 11.15], [s1 - 18, s * 11.15], 'white'));
  }
  for (const s of [-1, 1]) { // rockets: 8 ft from the center line, front face 27.5 from the guardrail
    const c = -96, f = 9.5, b = 20.2, z0 = s * 131, z1 = s * 150.6;
    out.push(prism([[c - f, z0], [c + f, z0], [c + b, z1], [c - b, z1]], 0, 94, 'rocket'), box(c - 17.6, c + 17.6, 0, 74, z1, s * HALF_W, 'rocket back'));
    out.push(tape([c, z0], [c, z0 - s * 18], 'white'));
    for (const t of [-1, 1]) { const a = 61.25 * Math.PI / 180, m = [c + t * (f + b) / 2, (z0 + z1) / 2]; out.push(tape(m, [m[0] + t * Math.sin(a) * 18, m[1] - s * Math.cos(a) * 18], 'white')); }
  }
  out.push(tape([at(84) + ramp, -HALF_W], [at(84) + ramp, HALF_W], 'team'), tape([s0, -HALF_W], [s0, HALF_W], 'team'));
  return out;
}
const flip = ([x, z]) => [-x, -z];
const turned = p => p.kind === 'box' ? { ...p, x0: -p.x1, x1: -p.x0, z0: -p.z1, z1: -p.z0 } : p.kind === 'hull' ? { ...p, points: p.points.map(([x, y, z]) => [-x, y, -z]) } : { ...p, from: flip(p.from), to: flip(p.to) };

export function fieldPieces() {
  const blue = half(), out = [...blue.map(p => ({ ...p, side: 'blue' })), ...blue.map(p => ({ ...turned(p), side: 'red' }))];
  for (const s of [-1, 1]) out.push(box(-HALF_L - 8, HALF_L + 8, 0, 19, s * HALF_W, s * (HALF_W + 4), 'guardrail'));
  out.push(hull([[-4, 0], [-3, 0.9375], [3, 0.9375], [4, 0]].flatMap(([x, y]) => [[x, y, 22.75], [x, y, HALF_W]]), 'cable protector'));
  out.push(tape([-HALF_L, 0], [HALF_L, 0], 'black'));
  return out;
}
/** The three driver stations of each side: their middle (z), and how wide one is. Inches. */
export const WALL = { mid: 0, wide: 1.82 / IN };
