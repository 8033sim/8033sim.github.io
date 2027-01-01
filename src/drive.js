// Driving physics. No graphics here, so the tests run the same code as the sim.
import { fieldPieces, IN, HALF_L, HALF_W } from '#game/field.js';
import { ROBOTS } from '#game/robots.js';

export const DT = 1 / 240;
const LB = 0.45359237, G = 9.81, FT = 0.3048;
export const MOTORS = { // free speed rpm, stall torque Nm, torque per ampere
  'Kraken X60': { rpm: 6000, stall: 7.09, kt: 7.09 / 366 },
  NEO: { rpm: 5676, stall: 2.6, kt: 2.6 / 105 }, CIM: { rpm: 5330, stall: 2.41, kt: 2.41 / 131 }, MiniCIM: { rpm: 5840, stall: 1.41, kt: 1.41 / 89 },
};
/** Values that the driver can change. guess: not from the binder or the manual. */
export const DEFAULTS = {
  drive: 'swerve', motor: 'Kraken X60', weight: 125, ratio: 6.75, wheel: 4, amps: 80, grip: 1.1, turn: 540, steer: 900, curve: 1.6, slow: 35, ramp: 0, hold: true, cog: 10, highGear: true,
};
/** The normal values of one robot. */
export const normal = spec => ({ ...DEFAULTS, ...(spec.cog && { cog: spec.cog }), ...spec.set });
const EXTRA = 13 + 15; // lb, battery and bumpers. The bumpers are a guess
export const ROBOT = { bumper: 3.25, low: 2.25, high: 7.25, clear: 2.6 };

const rot = (q, v) => { // vector turned by a quaternion
  const { x, y, z, w } = q, [a, b, c] = v, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const xyz = v => ({ x: v[0], y: v[1], z: v[2] });

/** The world with the field in it. Several robots can stand in the same one. */
export function makeWorld(RAPIER) {
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 }); world.timestep = DT;
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), add = d => world.createCollider(d.setFriction(0.3).setRestitution(0.1).setCollisionGroups(0x0001ffff), fixed);
  add(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0));
  for (const p of fieldPieces()) {
    if (!p.solid) continue;
    if (p.kind === 'box') add(RAPIER.ColliderDesc.cuboid((p.x1 - p.x0) / 2 * IN, (p.y1 - p.y0) / 2 * IN, (p.z1 - p.z0) / 2 * IN).setTranslation((p.x0 + p.x1) / 2 * IN, (p.y0 + p.y1) / 2 * IN, (p.z0 + p.z1) / 2 * IN));
    else add(RAPIER.ColliderDesc.convexHull(new Float32Array(p.points.flat().map(v => v * IN))));
  }
  return world;
}

export class DriveSim {
  /** Robot axes: +x forward, +y up, +z right. heading: turn about up, 0 looks along +x, positive is to the left. */
  constructor(RAPIER, settings = {}, robot = ROBOTS[0], shared = null) {
    this.R = RAPIER; this.set = { ...normal(robot), ...settings };
    const world = this.world = shared ?? makeWorld(RAPIER);
    const body = this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true));
    this.modules = []; this.t = 0; this.cmd = { x: 0, z: 0, turn: 0, slow: false, robot: false, face: null, nudge: null, limit: 1 }; this.ramped = [0, 0]; this.held = null;
    this.peak = 0; this.gear = this.set.highGear;
    this.shell = []; this.setRobot(robot, settings); this.reset();
  }
  /** Another robot: frame, bumpers and drive. */
  setRobot(robot, settings = {}) {
    const { body, world, R: RAPIER } = this; this.robot = robot; this.size = robot.size; this.tankDrive = robot.tank ?? ROBOTS[0].tank;
    for (const c of this.shell) world.removeCollider(c, false); this.shell = []; this.modules = [];
    const mine = d => this.shell.push(world.createCollider(d.setDensity(0).setFriction(0.3).setRestitution(0.15).setCollisionGroups(0x000affff), body));
    const a = this.size.l / 2 + ROBOT.bumper, b = this.size.w / 2 + ROBOT.bumper, r = 2.5, ring = [];
    for (const [sx, sz, from] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let i = 0; i <= 4; i++) {
      const t = (from + i * 22.5) * Math.PI / 180;
      ring.push([sx * (a - r) + r * Math.cos(t), sz * (b - r) + r * Math.sin(t)]);
    }
    const slab = (scale, y0, y1) => RAPIER.ColliderDesc.convexHull(new Float32Array(ring.flatMap(([x, z]) => [[x * scale, y0, z * scale], [x * scale, y1, z * scale]]).flat().map(v => v * IN)));
    mine(slab(1, ROBOT.low, ROBOT.high));
    mine(RAPIER.ColliderDesc.cuboid(4 * IN, 19 * IN, 4 * IN).setTranslation(-3 * IN, 27 * IN, 0)); // the tower, only matters if the robot falls over
    this.configure({ ...normal(robot), ...settings }); this.gear = this.set.highGear;
  }

  configure(settings) {
    Object.assign(this.set, settings);
    const s = this.set, m = this.mass = (s.weight + EXTRA) * LB, h = 36 * IN, w = this.size.w * IN, l = this.size.l * IN, tank = this.tankDrive;
    this.body.setAdditionalMassProperties(m, { x: 0, y: s.cog * IN, z: 0 }, { x: m * (w * w + h * h) / 12, y: m * (w * w + l * l) / 12, z: m * (l * l + h * h) / 12 }, { x: 0, y: 0, z: 0, w: 1 }, true);
    const R = this.radius = (s.drive === 'swerve' ? s.wheel : tank.wheel) / 2 * IN, dx = (this.size.l / 2 - ROBOT.clear) * IN, dz = (this.size.w / 2 - ROBOT.clear) * IN, old = this.modules;
    // swerve: a wheel in each corner. tank: 6 wheels, the middle ones lower
    const at = s.drive === 'swerve' ? [[dx, 0, -dz], [dx, 0, dz], [-dx, 0, -dz], [-dx, 0, dz]] : [-1, 1].flatMap(z => [[tank.space * IN, 0, z * tank.half * IN], [0, -tank.drop * IN, z * tank.half * IN], [-tank.space * IN, 0, z * tank.half * IN]]);
    this.modules = at.map(([x, y, z], i) => ({ x, y: R + y, z, angle: old.length === at.length ? old[i].angle : 0, spin: 0, load: 0, slip: false, roll: 0, up: 0 }));
    this.k = m * G / 4 / 0.004; // tire and frame: 4 mm under the weight of the robot
    this.c = 2 * 0.6 * Math.sqrt(this.k * m / 4);
    this.held = null;
  }

  get tank() { return this.set.drive !== 'swerve'; }
  /** Largest push of one wheel (N) at a speed, and the free speed (m/s). */
  motor() {
    const s = this.set, R = this.radius, k = this.tankDrive;
    const [m, ratio, amps, share] = this.tank ? [MOTORS[k.motor], this.gear || !k.low ? k.high : k.low, k.amps, k.motors / 3] : [MOTORS[s.motor] ?? MOTORS.NEO, s.ratio, s.amps, 1];
    return { free: m.rpm / 60 * 2 * Math.PI / ratio * R, stall: m.stall * ratio * 0.9 / R * share, limit: m.kt * amps * ratio * 0.9 / R * share };
  }
  /** The top speed that the driver asks for: a little under the free speed, as in real robot code. */
  get top() { return this.motor().free * 0.95; }

  reset(x = -HALF_L * IN + 130 * IN, z = 0, heading = 0, y = 0.002) {
    const b = this.body; this.home = [x, z, heading, y];
    b.setTranslation({ x, y, z }, true); b.setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.held = null; this.ramped = [0, 0]; this.peak = 0; for (const m of this.modules) { m.angle = 0; m.spin = 0; }
  }
  get heading() { const f = rot(this.body.rotation(), [1, 0, 0]); return Math.atan2(-f[2], f[0]); }
  get upright() { return rot(this.body.rotation(), [0, 1, 0])[1] > 0.5; }
  get speed() { const v = this.body.linvel(); return Math.hypot(v.x, v.z); }

  /** x, z: -1..1 across the field (or forward and right of the robot, if robot is true). turn: -1..1, left is positive. */
  drive(cmd) { Object.assign(this.cmd, cmd); }

  step() { this.push(); this.world.step(); this.after(); }
  /** Motors, wheels and grip for one step. The world moves after all robots have pushed. */
  push() {
    if (this.rail) { this.before = [0, 0]; for (const m of this.modules) m.spin = 0; return; } // in the climb: the robot does not stand on its wheels
    const { body, cmd, set: s, radius: R } = this, q = body.rotation(), pos = body.translation(), lin = body.linvel(), ang = body.angvel(), com = body.worldCom();
    const heading = this.heading, motor = this.motor(), scale = (cmd.slow ? s.slow / 100 : 1) * cmd.limit, before = this.before = [lin.x, lin.z];
    // --- what the driver wants, in robot axes: forward, right (m/s), turn to the left (rad/s)
    let want = [cmd.x * this.top * scale, cmd.z * this.top * scale];
    if (s.ramp > 0) { // the driver's own limit of the acceleration, ft/s^2
      const d = [want[0] - this.ramped[0], want[1] - this.ramped[1]], n = Math.hypot(...d), most = s.ramp * FT * DT;
      want = n > most ? [this.ramped[0] + d[0] / n * most, this.ramped[1] + d[1] / n * most] : want;
    }
    this.ramped = want;
    if (cmd.nudge && !cmd.robot && !this.tank && Math.hypot(...want) > 0.05) want = [want[0] + cmd.nudge[0], want[1] + cmd.nudge[1]]; // the camera of the robot moves it in front of the goal
    let turn = cmd.turn * s.turn * Math.PI / 180 * scale;
    let [fwd, right] = want;
    if (!cmd.robot && !this.tank) fwd = want[0] * Math.cos(heading) - want[1] * Math.sin(heading), right = want[0] * Math.sin(heading) + want[1] * Math.cos(heading);
    if (cmd.face !== null && Math.abs(cmd.turn) < 0.01) { this.held = null; turn = clamp(wrap(cmd.face - heading) * 9, -7.5, 7.5); } // turns to the goal by itself
    else if (!this.tank && s.hold) { // keep the heading while the turn stick is in the middle
      if (Math.abs(cmd.turn) > 0.01) this.held = null;
      else if (this.held === null) { if (Math.abs(ang.y) < 0.6) this.held = heading; }
      else { const e = wrap(this.held - heading); if (Math.abs(e) > 0.6) this.held = heading; else if (Math.hypot(...want) > 0.05 || Math.abs(e) > 0.02) turn = clamp(e * 7, -4, 4); }
    }
    // --- each wheel
    const targets = this.modules.map(m => {
      if (this.tank) return [fwd + (m.z > 0 ? 1 : -1) * turn * this.tankDrive.half * 1.07 * IN, 0];
      return [fwd + turn * m.z, right - turn * m.x];
    });
    const fastest = Math.max(...targets.map(t => Math.hypot(...t))), shrink = fastest > this.top ? this.top / fastest : 1, still = fastest < 0.03;
    const share = this.mass / this.modules.length, up = rot(q, [0, 1, 0]);
    this.modules.forEach((m, i) => {
      let [tx, tz] = targets[i].map(v => v * shrink), goal = 0;
      if (!this.tank) {
        if (!still) {
          let to = Math.atan2(tz, tx), e = wrap(to - m.angle), sign = 1;
          if (Math.abs(e) > Math.PI / 2) { e = wrap(e + Math.PI); sign = -1; }
          m.angle = wrap(m.angle + clamp(e, -1, 1) * Math.min(1, s.steer * Math.PI / 180 * DT / Math.max(Math.abs(e), 1e-9)) * (Math.abs(e) > 1 ? 1 / Math.abs(clamp(e, -1, 1)) * Math.abs(e) : 1));
          goal = Math.hypot(tx, tz) * sign * Math.max(0, Math.cos(e));
        }
      } else goal = tx;
      const roll = rot(q, [Math.cos(m.angle), 0, Math.sin(m.angle)]), hub = rot(q, [m.x, m.y, m.z]).map((v, j) => v + [pos.x, pos.y, pos.z][j]);
      // the wheel feels the floor in 7 directions, so it rolls up ramps and over the cable protector
      let pen = 0, dir = null, on = null;
      for (let j = -3; j <= 3; j++) {
        const a = j * Math.PI / 12, d = [0, 1, 2].map(n => -up[n] * Math.cos(a) + roll[n] * Math.sin(a));
        const hit = this.world.castRay(new this.R.Ray(xyz(hub), xyz(d)), R, true, undefined, 0x00010001, undefined, body);
        if (hit && R - hit.timeOfImpact > pen + 1e-6) pen = R - hit.timeOfImpact, dir = d, on = hit.collider.parent();
      }
      m.load = 0; m.slip = false; m.up = pen; m.on = on; // on: the body that the wheel stands on, null in the air
      if (dir) {
        const n = dir.map(v => -v), p = hub.map((v, j) => v + dir[j] * (R - pen)), arm = [p[0] - com.x, p[1] - com.y, p[2] - com.z], w = cross([ang.x, ang.y, ang.z], arm), v = [lin.x + w[0], lin.y + w[1], lin.z + w[2]], moves = on.isDynamic();
        if (moves) { const u = on.velocityAtPoint(xyz(p)); v[0] -= u.x; v[1] -= u.y; v[2] -= u.z; } // on a charge station only the speed against its surface counts
        const N = m.load = clamp(this.k * Math.min(pen, 0.02) - this.c * dot(v, n), 0, 6 * this.mass * G / 4);
        const side = cross(n, roll), long = cross(side, n), size = Math.hypot(...long) || 1, L = long.map(x => x / size); let vl = dot(v, L), vs = dot(v, side);
        // rubber does not creep down a tilted deck: while the robot stands, each wheel remembers its spot on the moving body and is pulled back to it. At most 5 mm, then it slips
        const held = moves && still; if (!held) m.spot = null;
        else {
          const o = on.translation(), t = on.rotation(), rel = [p[0] - o.x, p[1] - o.y, p[2] - o.z]; m.spot ??= rot({ x: -t.x, y: -t.y, z: -t.z, w: t.w }, rel);
          const away = rot(t, m.spot).map((v, j) => rel[j] - v), far = Math.hypot(...away); if (far > 0.005) m.spot = m.spot.map((v, j) => v + (rot({ x: -t.x, y: -t.y, z: -t.z, w: t.w }, rel)[j] - v) * (1 - 0.005 / far));
          const k = 20 * Math.min(1, 0.005 / (far || 1)); vl += dot(away, L) * k; vs += dot(away, side) * k;
        }
        // the wheel spins up and can slip: the grip works against the slip, so a spinning wheel holds less to the side
        const inertia = 1.2, stiff = share / DT * 0.3, hold = s.grip * N, u0 = m.spin * R;
        const free = Math.max(0, motor.stall * (1 - Math.abs(u0) / motor.free)), push = goal - u0;
        const most = push * u0 < 0 ? motor.limit : Math.min(motor.limit, free);
        const drag = clamp(u0 * 200, -1, 1) * 0.02 * N;
        let u = u0, k = stiff, fm = 0;
        for (let j = 0; j < 6; j++) { // the wheel is light, so its new speed is solved together with the grip
          k = Math.min(stiff, hold / Math.max(Math.hypot(u - vl, vs), 1e-6));
          const gain = inertia / DT; // the speed control reaches its goal in one step, if the current is enough
          u = (inertia / DT * u0 + gain * goal + k * vl - drag) / (inertia / DT + gain + k); fm = gain * (goal - u) + k * (goal - vl);
          if (Math.abs(fm) > most) { fm = clamp(fm, -most, most); u = (inertia / DT * u0 + fm + k * vl - drag) / (inertia / DT + k); } else u = (inertia / DT * u0 + fm + k * vl - drag) / (inertia / DT + k);
        }
        const fl = k * (u - vl), fs = -k * vs;
        m.slip = k < stiff * 0.98; m.spin = u / R;
        const J = [0, 1, 2].map(j => (n[j] * N + L[j] * fl + side[j] * fs) * DT);
        body.applyImpulseAtPoint(xyz(J), xyz(p), true); if (moves) on.applyImpulseAtPoint(xyz(J.map(v => -v)), xyz(p), true);
      } else m.spot = null, m.spin += clamp(goal / R - m.spin, -1, 1);
      m.roll += m.spin * DT;
    });
  }
  after() {
    const { body, before } = this, pos = body.translation(); this.t += DT;
    const after = body.linvel(); this.accel = Math.hypot(after.x - before[0], after.z - before[1]) / DT; this.peak = Math.max(this.peak * 0.997, this.accel);
    if (pos.y < -2 || Math.abs(pos.x) > 12 || Math.abs(pos.z) > 7) this.reset(...this.home); // never lose the robot
  }
}
