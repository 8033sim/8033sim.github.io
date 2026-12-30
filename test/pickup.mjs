// How often does a pickup work? node test/pickup.mjs
import RAPIER from '@dimforge/rapier3d-compat'; import { DriveSim, DEFAULTS, DT } from '../src/drive.js'; import { Game } from '../src/game.js'; import { IN } from '../src/field.js';
await RAPIER.init();
const go = (z, turn, speed, first) => { const g = new Game(new DriveSim(RAPIER, DEFAULTS)); g.held = null; g.sim.reset(-215 * IN, z * IN, Math.PI + turn); g.intake(true); const got = [];
  for (let n = 0; n < first; n++) { // drive in with the intake down until it has a ball, back out, and again
    let t = 0; for (; t < 2.5 && !g.held; t += DT) { g.sim.drive({ x: -speed, z: 0, turn: 0 }); g.step(); } got.push(g.held ? +t.toFixed(1) : '-'); if (!g.held) { const p = g.sim.body.translation(); got.push('robot x ' + (p.x / IN).toFixed(0)); break; }
    g.held = null; for (t = 0; t < 1; t += DT) { g.sim.drive({ x: 0.5, z: 0, turn: 0 }); g.step(); } g.setPose('floor'); } return got; };
for (const speed of [0.3, 0.6, 1]) for (const z of [68, 72, 75, 78, 82]) console.log('speed', speed, 'z', z, 'straight', go(z, 0, speed, 4).join(' '), '| turned 15', go(z, 0.26, speed, 2).join(' '));
