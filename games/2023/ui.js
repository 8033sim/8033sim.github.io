// What the page says and shows about the 2023 game. The page itself is in src/main.js.
import { HALF_L, IN, STATIONS } from './field.js';
import { cleanSetup, lowered } from './game.js';

export const GAME = { id: '2023', name: 'Charged Up', save: 'charged-up-sim-1', climb: 'Balance', behind: 'Grid', sides: 'driver' };
/** The choices that a new player starts with. */
export const VIEW = { robot: 'a01', turret: true, assist: false, hold: 'cone', setup: cleanSetup() };
/** Values from an older version of the page. */
export const older = v => { v.setup = cleanSetup(v.setup); return v; };
/** The poses of the four buttons for heights. */
export const HEIGHTS = ['low', 'mid', 'high', 'stow'];
export const helpers = (game, spec, view) => { game.autoAim = spec.turret ? view.turret : view.assist; };
const ON = [['off', 'Off'], ['on', 'On']], yes = v => v ? 'on' : 'off', cap = s => s[0].toUpperCase() + s.slice(1), side = k => k === 'red' ? 'Red' : 'Blue';
/** The pieces that wait in the middle of the field, from the barrier to the scoring table. */
const STAGED = { mixed: ['Two of each', ['cube', 'cone', 'cone', 'cube']], cones: ['Four cones', ['cone', 'cone', 'cone', 'cone']], cubes: ['Four cubes', ['cube', 'cube', 'cube', 'cube']] };
const staged = l => Object.keys(STAGED).find(k => STAGED[k][1].every((v, i) => v === l[i])) ?? 'mixed';

/** Rows in the settings. c: what the page gives: view, spec, option(list, label, values, get, put, note, locked) ... */
export function general(c, list) {
  const { view, spec } = c; if (spec.turret) c.option(list, 'Turret aims by itself', ON, () => yes(view.turret), v => { view.turret = v === 'on'; c.helpers(); });
  else c.option(list, 'Turn to the goal by itself', ON, () => yes(view.assist), v => { view.assist = v === 'on'; c.helpers(); });
}
/** Rows in the setup of a match. */
export function options(c, list) {
  const { view, game } = c; if (!game.only) c.option(list, 'Robot starts with', [['cone', 'Cone'], ['cube', 'Cube']], () => view.hold, v => { view.hold = game.start.hold = v; });
  for (const k of view.team === 'red' ? ['red', 'blue'] : ['blue', 'red']) c.option(list, `${side(k)} pieces on the field`, Object.entries(STAGED).map(([id, [name]]) => [id, name]), () => staged(view.setup[k]), v => { view.setup[k] = [...STAGED[v][1]]; c.sent(k); }, 'The four pieces in the middle of the field.', !c.boss && k !== view.team);
}
/** The pose of a robot in the pictures. tools/port.mjs measures robots in the same one. */
export const picture = r => r.poses.midCone ?? r.poses.midCube ?? r.poses.shelfCone ?? r.poses.lowCube ?? r.poses.stow;
/** What a robot can do, for the robot page. bar(name, text, part) makes one line. */
export function card(r, bar) {
  const can = (kind, l) => l.filter(([k]) => r.poses[k + kind]).map(([, name]) => name), rows = [['Cone', 'low'], ['Cube', 'low']].map(([kind]) => [kind, can(kind, [['low', 'low'], ['mid', 'middle'], ['high', 'high']])]).filter(([, l]) => l.length);
  const from = kind => [...new Set(can(kind, [['floor', 'floor'], ['tip', 'floor'], ['shelf', 'shelf'], ['chute', 'chute']]))].join(', ') || 'nowhere';
  return { reach: rows.map(([kind, l]) => bar(`${kind}s`, l.length === 1 ? `${l[0]} only` : l.join(', '), l.length / 3)).join(''), more: rows.map(([kind]) => bar(`${kind}s from`, from(kind))).join('') + bar('Frame', `${Math.round(r.size.w)} x ${Math.round(r.size.l)} in`), text: r.poses.tipCone ? '' : r.poses.floorCone ? '<p><b>Lying cones</b> It cannot pick them up.</p>' : '' };
}

// --- the two switches of the driver. want: { mode: cubes, feed: 0 floor, 1 shelf, 2 chute }
const FROM = ['Floor', 'Shelf', 'Chute'], kind = c => c.game.only ?? (c.want.mode ? 'cube' : 'cone');
const places = c => { const k = cap(kind(c)), p = c.spec.poses; return [0, 1, 2].filter(i => [p['floor' + k] || p['tip' + k], p['shelf' + k], p['chute' + k]][i]); };
export const mode = c => { const { game, want } = c; if (game.only) return `This robot only takes ${game.only}s`; want.mode = !want.mode; return want.mode ? 'Cubes' : 'Cones'; };
export const swap = c => { const l = places(c); if (l.length < 2) return l.length ? `This robot takes ${kind(c)}s only from the ${FROM[l[0]].toLowerCase()}` : 'This robot has no intake for this'; c.want.feed = l.find(i => i > c.want.feed) ?? l[0]; return `Intake: ${FROM[c.want.feed].toLowerCase()}`; };
/** The switches on the screen: text, lit, fixed (this robot has no choice), hidden. */
export const switches = c => { const { game } = c, l = places(c); return { mode: { text: kind(c) === 'cube' ? 'Cubes' : 'Cones', on: kind(c) === 'cube', fixed: !!game.only }, feed: { text: FROM[game.feeds], on: game.feeds > 0, fixed: l.length < 2, hidden: !l.length } }; };

// --- while driving
export const points = (game, k) => game.score[k] + game.f.hab(k);
export const holding = game => game.held ? `, ${game.held.kind}` : ', empty';
/** The ring at the goal: place (inches), direction, color. And what the word Ready says. flat: it lies around a pole or in a node. */
export function goal(game) {
  const { ready } = game, g = game.aimed, shelf = g?.half && !g.kind && !g.tall, flat = g && !g.tall, ring = g && { at: [g.at[0], g.at[1] + (g.tall ? g.tall / 2 : g.kind === 'hybrid' || shelf ? 1 : g.kind === 'cube' ? 4 : 1), g.at[2] + (g.tall ? 2 : 0)], n: g.n, flat, color: ready ? '#1fc48c' : '#ffffff' };
  return { ring, text: ready ? 'Ready' : '', warn: false };
}
/** The state of the charge station, if there is one to tell. */
export function climbing({ game }) {
  const way = game.climbs && game.way; if (way) return way.phase === 'go' ? 'Driving to the ramp' : way.phase === 'up' ? 'Up the ramp' : way.stay ? 'Balanced' : 'Balancing';
  return game.hab > 2 ? `${game.hab === 10 ? 'Engaged' : 'Docked'}, +${game.hab}` : game.hab ? `Parked, +${game.hab}` : '';
}
/** Show the balance button? x: field, m. k: 1 blue, -1 red. In a match in the end game, and in auto; else beside the own charge station. */
export const canClimb = ({ game, phase }, x, k) => !game.climbs && !game.over && game.hab < 10 && (game.match && phase.name !== 'Teleop' || HALF_L - Math.abs(x) / IN < 230 && x * k < 0 && !game.match && Math.abs(Math.abs(x) / IN - Math.abs(STATIONS[0].at[0])) < 90);
/** Pieces beside the driver stations. */
export const stock = ({ game }) => Object.fromEntries(['blue', 'red'].map(k => [k, game.f.stocks[k].cone + game.f.stocks[k].cube]));
export { lowered };
