// The game pieces of 2023: a hollow rubber cone and an inflated cube. Bodies, air, and when one comes to rest in a node. No graphics here.
import { IN } from './field.js';

const G = 9.81, D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), arr = v => [v.x, v.y, v.z];
const rot = (q, [a, b, c]) => { const { x, y, z, w } = q, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
const back = (q, v) => rot({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v), turned = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

/** Height, base and weight: manual 5.8. The profile comes from the field CAD: slab = thickness of the base with its feet, r0 and r1 = outside of the cone over the base and at the tip.
 *  com: height of the center of mass. spin: inertia / mass (in^2) across and along the axis. Both from the CAD solid: with the density of rubber (1.2) it weighs just the 653 g of the manual.
 *  open: radius of the hole in the base. sit: how deep the top of a pole (radius 0.83) goes in, until the inside is as narrow as the pole. nest: how much higher a second cone sits on the first */
export const CONE = { kind: 'cone', mass: 0.653, tall: 12.8125, base: 8.375, slab: 0.73, r0: 2.95, r1: 0.9, com: 4.06, spin: [17.46, 8.87], open: 2.88, sit: 11.1, nest: 2.05, grip: 0.7, bounce: 0.15 }; // grip and bounce: guess
/** Size and weight: manual. core and round: corners of the CAD cube. drag: drag coefficient, guess. swept: air inside and around it that has to move too (kg): 10 g inside from the volume, 6 g around it is a guess */
export const CUBE = { kind: 'cube', mass: 0.071, size: 9.5, core: 1.97, round: 2.78, drag: 0.8, swept: 0.016, grip: 0.6, bounce: 0.45 }; // grip and bounce: guess
const PULL = 0.5 * 1.2 * CUBE.drag * (CUBE.size * IN) ** 2, HEAVY = CUBE.mass + CUBE.swept; // kg/m, and the mass that has to be moved
/** The speed at which a falling cube gets no faster: about 5 m/s. It is there after about 1 m. */
CUBE.terminal = Math.sqrt(CUBE.mass * G / PULL);
/** For aiming: one step of flight for a place and a speed, changed in place. The cone has nearly no drag. */
export function fly(kind, p, v, dt) { const cube = kind === 'cube', k = cube ? PULL * Math.hypot(...v) / HEAVY : 0.05; v[1] -= G * (cube ? CUBE.mass / HEAVY : 1) * dt; for (let i = 0; i < 3; i++) { v[i] /= 1 + k * dt; p[i] += v[i] * dt; } }

/** A piece that does not take part yet (body off). Body origin: middle of the cube; for the cone the point on its axis at half height, the tip is +y. */
export function makePiece(R, world, kind, i) {
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setCcdEnabled(true)), Max = R.CoefficientCombineRule.Max; body.setEnabled(false);
  const P = kind === 'cone' ? CONE : CUBE, add = d => world.createCollider(d.setFriction(P.grip).setRestitution(P.bounce).setFrictionCombineRule(Max).setRestitutionCombineRule(Max).setCollisionGroups(0x00020003), body);
  if (kind === 'cone') {
    const h = CONE.tall / 2, b = CONE.base / 2, c = b - 0.4, ring = (r, y, n = 10) => Array.from({ length: n }, (_, k) => [r * Math.cos(k / n * 2 * Math.PI), y, r * Math.sin(k / n * 2 * Math.PI)]), hull = pts => R.ColliderDesc.convexHull(new Float32Array(pts.flat().map(v => v * IN)));
    add(hull([-h, CONE.slab - h].flatMap(y => [[b, c], [c, b], [-c, b], [-b, c], [-b, -c], [-c, -b], [c, -b], [b, -c]].map(([x, z]) => [x, y, z]))).setDensity(0));
    add(hull([...ring(CONE.r0, CONE.slab - h), ...ring(CONE.r1, h)]).setDensity(0));
    const [a, s] = CONE.spin.map(v => v * IN * IN * CONE.mass); body.setAdditionalMassProperties(CONE.mass, { x: 0, y: (CONE.com - h) * IN, z: 0 }, { x: a, y: s, z: a }, { x: 0, y: 0, z: 0, w: 1 }, false);
  } else {
    add(R.ColliderDesc.roundCuboid(CUBE.core * IN, CUBE.core * IN, CUBE.core * IN, CUBE.round * IN).setDensity(0)); const s = HEAVY * 10 * IN * IN; // inertia of a thin skin, about 2/3 of half the size squared
    body.setAdditionalMassProperties(HEAVY, { x: 0, y: 0, z: 0 }, { x: s, y: s, z: s }, { x: 0, y: 0, z: 0, w: 1 }, false); body.setGravityScale(CUBE.mass / HEAVY, false);
  }
  return { i, kind, body, where: 'none', since: 0, pile: null, calm: 0, spin: true, low: (kind === 'cone' ? 2.3 : CUBE.size / 2 - 0.1) * IN };
}

/** Air and carpet, each step for a free piece. */
export function air(piece, dt) {
  const b = piece.body; if (b.isSleeping()) return; const v = b.linvel(), fast = Math.hypot(v.x, v.y, v.z), y = b.translation().y / IN, slow = fast < 0.35;
  if (piece.kind === 'cube') { const floor = y < 6; b.setLinearDamping(PULL * fast / HEAVY + (floor ? 0.5 : 0)); b.setAngularDamping(floor ? 3 : 1); } // the soft skin lies flat on the carpet and brakes: guess
  else { b.setLinearDamping(0.05); b.setAngularDamping(y < 7 ? slow ? 1.5 : 0.6 : 0.2); } // soft rubber on carpet: guess
  const w = b.angvel(), n = Math.hypot(w.x, w.y, w.z); piece.calm = fast < 0.05 && n < 0.2 ? piece.calm + 1 : 0; if (n > 30) b.setAngvel({ x: w.x * 30 / n, y: w.y * 30 / n, z: w.z * 30 / n }, true);
}

const axis = piece => rot(piece.body.rotation(), [0, 1, 0]);
/** Does the cone stand or lie? */
export const lying = piece => axis(piece)[1] > 0.9 ? 'up' : 'side';
/** Where the tip points, seen from above: [x, z] of length 1. */
export const tip = piece => { const a = axis(piece), n = Math.hypot(a[0], a[2]) || 1; return [a[0] / n, a[2] / n]; };

/* How exact a cone has to come down. The hole has a radius of 2.88, the pole 0.83: with the axis up to 2.05 beside the pole it goes over without touching.
   A little more still works, because the plug on the pole is round and the rubber gives: +0.4, guess. So 2.45 in.
   Tilt: the inside wall leans 11 degrees. Rubber on the plug (grip about 0.8) slides down as long as the wall is steeper than 39 degrees against the floor: 90 - 39 - 11 = 40. Taken: 35. */
const SLACK = 0.4, FREE = CONE.open - 0.83 + SLACK, LEAN = Math.cos(35 * D), SIDEWAYS = 1.2; // m/s: in the 30 ms until the pole is 2 in inside, a faster cone would knock it with its rim. guess

/** How high its origin is over a flat floor when the piece touches it, however it is turned. Inches. */
const reach = (kind, q) => { const u = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => rot(q, e)[1]), s = Math.hypot(u[0], u[2]); return kind === 'cone' ? Math.max(CONE.tall / 2 * u[1] + CONE.base / 2 * s, -CONE.tall / 2 * u[1] + CONE.r1 * s) : CUBE.round + CUBE.core * (Math.abs(u[0]) + Math.abs(u[1]) + Math.abs(u[2])); };

/** Does this free piece come to rest in the node now? n: how many pieces are in it already. The caller asks only for pieces that no robot holds. */
export function lands(node, piece, n = 0) {
  const t = piece.body.translation(), dx = t.x / IN - node.at[0], dz = t.z / IN - node.at[2], y = t.y / IN - node.at[1]; if (Math.abs(dx) > 15 || Math.abs(dz) > 15 || y < -1 || y > 40) return false; // the cheap test first
  const v = arr(piece.body.linvel()), flat = Math.hypot(v[0], v[2]), cone = piece.kind === 'cone';
  if (node.kind === 'cone') {
    if (!cone || v[1] > 0.3 || flat > SIDEWAYS) return false; const q = piece.body.rotation(); if (rot(q, [0, 1, 0])[1] < LEAN) return false;
    const top = n ? CONE.tall - CONE.sit + (n - 1) * CONE.nest : 0, p = back(q, [-dx, top - y, -dz]), deep = p[1] + CONE.tall / 2; // the top of the pole (or of the cone on it) as the cone sees it: deep = how far it is inside
    const ahead = back(q, v.map(c => c / IN * 0.02)); return deep > -0.6 && deep < 9 && Math.hypot(p[0], p[2]) < FREE - Math.max(0, deep) * 0.15 && Math.hypot(p[0] - ahead[0], p[2] - ahead[2]) < FREE;
  }
  // slow, and it touches what is below it (not the top of a bounce). On or between other pieces it can lie anyhow, then it has to be still for 0.1 s (air() counts the steps)
  const fast = Math.hypot(...v), swing = Math.hypot(...arr(piece.body.angvel())), still = piece.calm > 24; if (!still && (fast > 0.4 || swing > 3)) return false;
  if (Math.abs(dx) > node.half[0] + (node.kind === 'cube' && dx * node.n[0] < 0 ? 3.5 : 0) || Math.abs(dz) > node.half[1] || (node.kind === 'cube' && cone)) return false; // the middle of the piece counts: a guess for "fully inside". On a shelf a cube may hang over the back edge: table 6-1 says partially supported is enough
  if (still) return y > 1 && y < (n + 1) * CONE.tall; const q = piece.body.rotation(), high = reach(piece.kind, q), up = rot(q, [0, 1, 0])[1];
  return y > 1 && y < high + 0.4 && (cone ? up > 0.97 || Math.abs(up + 0.25) < 0.1 : high < CUBE.size / 2 + 0.35); // it stands or lies (then the tip is 14 degrees down), not on an edge
}

/** Where it lies in the node: { p: [m], q }. n: how many pieces are below it. A piece that is already there stays as it lies, from anywhere else it comes the normal way up. */
export function rest(node, piece, n = 0) {
  const t = piece.body.translation(), q = piece.body.rotation(), at = node.at, cone = piece.kind === 'cone', d = [t.x / IN - at[0], t.y / IN - at[1], t.z / IN - at[2]], f = rot(q, [1, 0, 0]), yaw = Math.atan2(-f[2], f[0]), m = p => p.map(v => v * IN);
  if (node.kind === 'cone') return { p: m([at[0], at[1] - CONE.sit + CONE.tall / 2 + n * CONE.nest, at[2]]), q: turned(yaw) };
  const here = Math.abs(d[0]) < node.half[0] + 1 && Math.abs(d[2]) < node.half[1] + 1 && d[1] > 1.5 && d[1] < CUBE.size * (n + 1) + 3, e = CUBE.size / 2;
  if (here) return { p: [t.x, t.y, t.z], q: { x: q.x, y: q.y, z: q.z, w: q.w } };
  return { p: m([at[0], at[1] + (cone ? CONE.tall / 2 : e) + n * CUBE.size, at[2]]), q: turned(0) };
}
