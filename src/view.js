// The two views behind the robot: to the field (the normal one) or back to the own wall. The sticks follow the picture: W always drives away from the camera.
const COS = Math.cos(50 * Math.PI / 180);
export class Turnable {
  /** sides: the game means left and right as the driver sees them, so they change with the view. */
  constructor(sides = false) { this.sides = sides; this.way = 1; this.old = null; this.hold = null; }
  get back() { return this.way < 0; }
  /** x, y: where the stick is now. */
  flip(x = 0, y = 0) { const was = this.old?.way ?? this.way; this.way = -this.way; this.old = Math.hypot(x, y) > 0 ? { x, y, way: was } : null; }
  /** 1 or -1 for the stick. Who holds it in one direction during the flip keeps driving the same way, until the stick is let go or moved somewhere else. */
  stick(x, y) { const o = this.old; if (o) { const r = Math.hypot(x, y); if (!r || x * o.x + y * o.y < COS * r * Math.hypot(o.x, o.y)) this.old = null; } return this.old ? o.way : this.way; }
  /** The side to align to. A flip while the button is held keeps the goal. */
  align(side) { if (side !== this.hold?.side) this.hold = side ? { side, to: this.sides && this.back ? side === 'left' ? 'right' : 'left' : side } : null; return this.hold?.to ?? null; }
}
