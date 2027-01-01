// The charge station: a deck that rocks on a double hinge, and two ramps whose feet slide on the carpet. No graphics here.
// Sizes: manual 5.4 and the field CAD. Inches from the middle of the station on the carpet, the physics changes them to meters.
import { IN, STATIONS } from './field.js';

const D = Math.PI / 180, DT = 1 / 240, xyz = v => ({ x: v[0], y: v[1], z: v[2] }), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Two hinge lines, 2.66 left and right of the middle and 6.57 high (CAD). The deck always turns about the one on its low side, so its own weight brings it back,
 *  and it lies really flat while the middle of all the weight is between the two lines. That is how the real one finds its level. */
const S = STATIONS[0], [PX, PY] = S.pivot;
/** lb: CAD volumes with usual densities. Which material is which is a guess. Ramp: from its hinge in the deck to the foot on the carpet. At the high end the hinge stops it at 71.5 degrees, and the foot hangs free (manual, CAD) */
export const DECK = { top: S.top, half: S.half, thick: 1.75, most: S.most, level: S.level, lb: 145 }, RAMP = { hinge: S.hinge, foot: [S.hinge[0] + 12.5, 0], most: S.angles.high + S.most, lb: 24 };
const DRAG = 25; // 1/s, how fast the hinges and the sliding feet use up a swing: a guess. With it an empty station needs about a second from the end to level
const LONG = Math.hypot(RAMP.foot[0] - RAMP.hinge[0], RAMP.hinge[1]), FLAT = Math.asin(RAMP.hinge[1] / LONG);
const OWN = 0x00400040, TOUCH = 0x0001000f, SKIRT = 0x0001000e; // only deck on hinge; wheels, robots and pieces; the same without carpet and wheels

/** Where the parts are at an angle: [x, y (m from the middle on the carpet), turn about z] of deck, ramp- and ramp+. At angle 0 all are [0, 0, 0]. */
export function shape(angle) {
  const c = Math.cos(angle), s = Math.sin(angle), up = PY + PX * Math.abs(s), deck = [s * PY * IN, (up - c * PY) * IN, angle];
  return [deck, ...[-1, 1].map(k => { // the foot stays on the carpet
    const [hx, hy] = [k * RAMP.hinge[0], RAMP.hinge[1]], x = deck[0] / IN + c * hx - s * hy, y = deck[1] / IN + s * hx + c * hy, a = -k * (Math.min(Math.asin(clamp(y / LONG, -1, 1)), RAMP.most * D - k * angle) - FLAT);
    return [(x - Math.cos(a) * hx + Math.sin(a) * hy) * IN, (y - Math.sin(a) * hx - Math.cos(a) * hy) * IN, a];
  })];
}

export class Balance {
  /** station: one of STATIONS. world: from makeWorld. */
  constructor(R, world, station) {
    this.R = R; this.world = world; this.side = station.side; this.at = [station.at[0] * IN, station.at[2] * IN]; this.angle = this.rate = 0; this.off = 0; this.past = [];
    const [cx, cz] = this.at, [hx, hz] = DECK.half, put = (d, body, groups, grip) => world.createCollider(d.setDensity(0).setFriction(grip).setRestitution(0).setCollisionGroups(groups), body);
    const box = (x0, x1, y0, y1, z0, z1) => R.ColliderDesc.cuboid((x1 - x0) / 2 * IN, (y1 - y0) / 2 * IN, (z1 - z0) / 2 * IN).setTranslation((x0 + x1) / 2 * IN, (y0 + y1) / 2 * IN, (z0 + z1) / 2 * IN);
    const base = this.base = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(cx, 0, cz)), stop = PY - (19 - PX) * Math.tan(DECK.most * D);
    put(box(-PX, PX, PY - 1, PY, -40, 40), base, OWN, 0); // its two long edges are the hinge lines
    for (const k of [-1, 1]) {
      put(box(k > 0 ? 17 : -19, k > 0 ? 19 : -17, stop - 1, stop, -40, 40), base, OWN, 0); // the deck ends here at 15 degrees
      put(R.ColliderDesc.convexHull(new Float32Array(S.guard.side.flatMap(([x, y]) => [48.2, S.guard.z[1]].flatMap(z => [x * IN, y * IN, k * z * IN])))), base, 0x0001ffff, 0.3); // guards on the short ends: CAD
    }
    const body = (lb, x, y, along, desc = R.RigidBodyDesc.dynamic()) => { // a plate, 96 across the field
      const m = lb * 0.45359237, a = along * IN, b = 2 * hz * IN, lean = x ? -Math.sign(x) * FLAT : 0;
      return world.createRigidBody(desc.setTranslation(cx, 0, cz).setCanSleep(false).setAdditionalMassProperties(m, { x: x * IN, y: y * IN, z: 0 }, { x: m * b * b / 12, y: m * (a * a + b * b) / 12, z: m * a * a / 12 }, { x: 0, y: 0, z: Math.sin(lean / 2), w: Math.cos(lean / 2) }));
    };
    const deck = this.deck = body(DECK.lb, 0, DECK.top - 0.9, 2 * hx); deck.setAngularDamping(DRAG);
    const plate = pts => R.ColliderDesc.convexHull(new Float32Array(pts.flatMap(([x, y]) => [-hz, hz].flatMap(z => [x * IN, y * IN, z * IN]))));
    put(plate([-1, 1].flatMap(k => [[k * (hx - 1.8), DECK.top], [k * hx, DECK.top - 0.95], [k * (hx - 1), DECK.top - DECK.thick]])), deck, TOUCH, 0.3); // the edge lies a little under the end of the ramp: no bumper catches on it
    put(box(-20, 20, PY, DECK.top - DECK.thick, -40, 40), deck, OWN, 0);
    for (const k of [-1, 1]) put(box(-hx, hx, 0.5, DECK.top - DECK.thick, k > 0 ? 47.5 : -47.9, k > 0 ? 47.9 : -47.5), deck, SKIRT, 0.3); // nothing gets under the deck when its edge is high. A simplification: the real one is open there
    // the deck turns about z and goes up a little when it rocks, nothing else
    const M = R.JointAxesMask;
    const line = { x: 0, y: PY * IN, z: 0 }; world.createImpulseJoint(R.JointData.generic(line, line, { x: 1, y: 0, z: 0 }, M.LinX | M.LinZ | M.AngX | M.AngY), base, deck, true);
    this.ramps = [-1, 1].map(k => {
      const ramp = body(RAMP.lb, k * (RAMP.hinge[0] + RAMP.foot[0]) / 2, RAMP.hinge[1] / 2, LONG), pts = [[24, 9.05], [36.76, 0.35], [36.76, 0], [24.3, 7.8]], at = { x: k * RAMP.hinge[0] * IN, y: RAMP.hinge[1] * IN, z: 0 };
      put(plate(pts.map(([x, y]) => [k * x, y])).setFrictionCombineRule(R.CoefficientCombineRule.Min), ramp, TOUCH, 0); // slides on the carpet and along bumpers. Wheels have their own grip, pieces too
      const j = world.createImpulseJoint(R.JointData.revolute(at, at, { x: 0, y: 0, z: 1 }), deck, ramp, true), far = RAMP.most * D - FLAT; j.setContactsEnabled(false); j.setLimits(k > 0 ? -far : -1, k > 0 ? 1 : far); return ramp;
    });
    this.own = new Set([base, deck, ...this.ramps].map(b => b.handle));
  }
  /** Puts all parts at an angle, with the speed that belongs to it. */
  place(angle, rate) {
    angle = clamp(angle, -DECK.most * D, DECK.most * D); const now = shape(angle), h = 1e-4, next = shape(angle + rate * h);
    [this.deck, ...this.ramps].forEach((b, i) => {
      const [x, y, a] = now[i], v = next[i].map((n, j) => (n - now[i][j]) / h), c = b.localCom();
      b.setTranslation({ x: this.at[0] + x, y, z: this.at[1] }, true); b.setRotation({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) }, true);
      const r = [Math.cos(a) * c.x - Math.sin(a) * c.y, Math.sin(a) * c.x + Math.cos(a) * c.y]; b.setLinvel({ x: v[0] - v[2] * r[1], y: v[1] + v[2] * r[0], z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: v[2] }, true); // the speed of a body is the speed of its center of mass
    });
    this.read();
  }
  read() { const q = this.deck.rotation(); this.angle = 2 * Math.atan2(q.z, q.w); if (this.angle > Math.PI) this.angle -= 2 * Math.PI; else if (this.angle < -Math.PI) this.angle += 2 * Math.PI; this.rate = this.deck.angvel().z; }
  reset() { this.off = 0; this.past.length = 0; this.place(0, 0); }

  before() { // a correction from the network comes in small steps, about 0.1 s, so that a robot on the deck does not jump
    if (!this.off) return; const part = Math.abs(this.off) < 0.02 * D ? this.off : this.off * 0.06; this.off -= part; this.place(this.angle + part, this.rate);
  }
  after() { this.read(); this.past.push(this.angle + this.off, this.rate); if (this.past.length > 240) this.past.splice(0, 2); }
  get level() { return Math.abs(this.angle) <= DECK.level * D; }
  /** What the server says. ago: how many steps ago that was in this browser (up to 119), so that a station that moves is compared with its own past.
   *  The past moves with each correction, also with the part that is still to come. So the next messages do not correct the same error again. */
  set(angle, rate, ago = 0) {
    const n = this.past.length - 2 - 2 * Math.round(ago), old = ago && n >= 0, e = angle - (old ? this.past[n] : this.angle + this.off), dv = (rate - (old ? this.past[n + 1] : this.rate)) * 0.5;
    if (Math.abs(e) > 8 * D) { const to = this.angle + this.off + e; this.off = 0; this.past.length = 0; return this.place(to, rate); }
    const de = Math.abs(e) < 0.1 * D ? 0 : e, dw = Math.abs(dv) < 0.08 ? 0 : dv; if (!de && !dw) return;
    this.off += de; for (let i = 0; i < this.past.length; i += 2) { this.past[i] += de; this.past[i + 1] += dw; } if (dw) this.place(this.angle, this.rate + dw);
  }
  /** on: a robot touches the station. other: it touches the carpet or something else of the field. by: other bodies that it touches, or whose forks it stands on (their numbers): robots and pieces. */
  holds(sim) {
    let on = false, other = false; const by = new Set(), me = sim.body.handle; const see = b => { if (!b) return; if (this.own.has(b.handle)) on = true; else if (b.isFixed()) other = true; else if (b.handle !== me) by.add(b.handle); };
    for (const m of sim.modules) see(m.on);
    for (const c of sim.shell) this.world.contactPairsWith(c, d => { const b = d.parent(); if (!b) return; let near = false; this.world.contactPair(c, d, m => { for (let i = 0; i < m.numContacts(); i++) if (m.contactDist(i) < 0.001) near = true; }); if (near) see(b); });
    return { on, other, docked: on && !other, by: [...by] };
  }
  /** For the picture, in field axes. q is the turn away from the level state. p: deck = middle of its top surface, ramps = middle of their hinge on the deck. */
  parts() {
    return [['deck', this.deck, 0, DECK.top], ['ramp-', this.ramps[0], -RAMP.hinge[0], RAMP.hinge[1]], ['ramp+', this.ramps[1], RAMP.hinge[0], RAMP.hinge[1]]].map(([name, b, x, y]) => {
      const t = b.translation(), q = b.rotation(), a = 2 * Math.atan2(q.z, q.w), c = Math.cos(a) * IN, s = Math.sin(a) * IN; return { name, p: [t.x + c * x - s * y, t.y + s * x + c * y, t.z], q: { x: q.x, y: q.y, z: q.z, w: q.w } };
    });
  }
}
