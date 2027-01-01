// The robots of 2023: only the ones in bots/, made by tools/make.mjs from tools/designs/. One entry has everything that differs: frame, drive, joints, poses and tools.
import { BOTS } from './bots/index.js';
/** The tank drive that a swerve robot gets if the driver asks for one. guess: a usual gearbox with two motors on each side */
const TANK = { motor: 'Kraken X60', motors: 2, high: 7, amps: 60, wheel: 4, space: 12.75, half: 11.5, drop: 0.1 };
export const ROBOTS = BOTS.map(r => r.tank ? r : { ...r, tank: { ...TANK, half: r.size.w / 2 - 1.75 } });
export const GROUPS = [...new Set(ROBOTS.map(r => r.group))], groupOf = r => r.group;
export const robotById = id => ROBOTS.find(r => r.id === id) ?? ROBOTS[0];
