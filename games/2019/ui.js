// What the page says and shows about the 2019 game. The page itself is in src/main.js.
import { HALF_L, IN } from './field.js';
import { cleanSetup, lowered } from './game.js';
import { HAB, length } from './climb.js';

export const GAME = { id: '2019', name: 'Deep Space', save: 'deep-space-sim-3', climb: 'Climb', behind: 'Wall' };
/** The choices that a new player starts with. */
export const VIEW = { robot: '254', turret: true, assist: false, hold: 'panel', setup: 'cargo' };
/** Values from an older version of the page. */
export const older = v => { if (v.ship) v.setup = v.ship; delete v.ship; v.setup = cleanSetup(v.setup); return v; };
/** The poses of the four buttons for heights. */
export const HEIGHTS = ['r1', 'r2', 'r3', 'ship'];
export const helpers = (game, spec, view) => { game.autoAim = spec.turret ? view.turret : view.assist; };
const ON = [['off', 'Off'], ['on', 'On']], yes = v => v ? 'on' : 'off';

/** Rows in the settings. c: what the page gives: view, spec, option(list, label, values, get, put, note, locked) ... */
export function general(c, list) {
  const { view, spec } = c; if (spec.turret) c.option(list, 'Turret aims by itself', ON, () => yes(view.turret), v => { view.turret = v === 'on'; c.helpers(); });
  else c.option(list, 'Turn to the goal by itself', ON, () => yes(view.assist), v => { view.assist = v === 'on'; c.helpers(); });
}
/** Rows in the setup of a match. */
export function options(c, list) {
  const { view, spec, game } = c; if (!spec.only) c.option(list, 'Robot starts with', [['panel', 'Hatch panel'], ['cargo', 'Cargo']], () => view.hold, v => { view.hold = game.start.hold = v; });
  for (const k of view.team === 'red' ? ['red', 'blue'] : ['blue', 'red']) c.option(list, `${k === 'red' ? 'Red' : 'Blue'} cargo ship`, [['cargo', 'Cargo'], ['panels', 'Null panels']], () => view.setup[k], v => { view.setup[k] = v; c.sent(k); }, 'The six bays on its sides start with this.', !c.boss && k !== view.team);
}
/** The pose of a robot in the pictures. tools/port.mjs measures ported robots in the same one. */
export const picture = r => r.poses.r2 ?? r.poses.h2 ?? r.poses.r1 ?? r.poses.h1;
/** What a robot can do, for the robot page. bar(name, text, part) makes one line. */
export function card(r, bar) {
  const rows = [['cargo', 'r'], ['panels', 'h']].map(([what, k]) => [what, ['low', 'middle', 'high'].filter((_, i) => r.poses[k + (i + 1)])]).filter(([, l]) => l.length), same = r.rig && rows.length === 2 && `${rows[0][1]}` !== `${rows[1][1]}` ? rows : [['', rows[0][1]]];
  return {
    reach: same.map(([what, l]) => bar(what ? `Rocket, ${what}` : 'Rocket', l.length === 1 ? `${l[0]} only` : l.join(', '), l.length / 3)).join(''),
    more: `${bar('Scores to', r.scores)}${bar('From the floor', !r.rig ? r.disc ? 'cargo and panels' : 'cargo' : r.disc ? 'panels' : r.mouth ? 'cargo' : 'nothing')}${bar('Climb', r.climb ? `level ${r.climb.level}, about ${Math.round(r.climb.hold ? r.climb.steps[r.climb.hold].t : length(r.climb))} s` : 'no', r.climb ? r.climb.level / 3 : 0)}${r.only ? bar('Takes', r.only === 'panel' ? 'only hatch panels' : 'only cargo') : ''}`,
    text: `<p><b>Climb</b> ${r.climb ? r.climb.text ?? `Like the climber of the block CAD. The time is an estimate.${r.climb.hold ? ' Then it can lift a partner: the partner drives on the forks, and you hold the button again.' : ''}` : 'None. It can park on the HAB.'}</p>`,
  };
}

// --- the two switches of the driver. want: { mode: hatch panels, feed: 1 = from the loading station }
const panels = ({ spec, want }) => spec.only ? spec.only === 'panel' : want.mode;
export const mode = c => { const { spec, want } = c; if (spec.only) return `This robot only takes ${spec.only === 'panel' ? 'hatch panels' : 'cargo'}`; want.mode = !want.mode; return want.mode ? 'Hatch panels' : 'Cargo'; };
export const swap = c => { const { spec, want } = c; if (panels(c)) return 'Only for cargo'; if (!spec.poses.load) return 'This robot takes cargo from the floor'; if (!spec.poses.floor) return 'This robot takes cargo from the station'; want.feed = want.feed ? 0 : 1; return want.feed ? 'Intake: station' : 'Intake: floor'; };
/** The switches on the screen: text, lit, fixed (this robot has no choice), hidden. */
export const switches = c => { const { spec, game } = c, h = panels(c), st = game.feeds; return { mode: { text: h ? 'Hatch panels' : 'Cargo', on: h, fixed: !!spec.only }, feed: { text: st ? 'Station' : 'Floor', on: st, fixed: !!spec.rig && !spec.poses.floor, hidden: h || !spec.poses.load } }; };

// --- while driving
export const points = (game, side) => game.score[side] + game.f.hab(side);
export const holding = game => !game.held ? ', empty' : game.held.kind === 'panel' ? ', panel' : ', cargo';
/** The ring at the goal: place (inches), direction, color. And what the word Ready says. */
export function goal(game) {
  const { ready } = game, g = game.held || game.pose === 'load' || game.pose === 'hload' ? game.aimed : null, open = g?.bays && !game.covered(g), ring = g && { at: g.at.map((v, i) => v + g.n[i] * 2 + (g.kind === 'top' && i === 1 ? 7 : 0)), n: g.n, color: open ? '#f2a516' : ready ? '#1fc48c' : '#ffffff' };
  return { ring, text: ready ? open ? 'Ready, but no panel' : 'Ready' : '', warn: open };
}
/** The state of the climb, if there is one to tell. */
export function climbing({ game, spec }) {
  const c = spec.climb, top = c && (c.hang ? c.hold ? c.steps[c.hold].t : length(c) : Infinity);
  return game.up && game.up < top - 1e-3 ? `Climb ${Math.round(game.up / length(c) * 100)} %` : game.hab ? `HAB level ${HAB.indexOf(game.hab)}, +${game.hab}` : game.up ? `On level ${c.level}` : game.climbs ? 'Lining up' : '';
}
/** Show the climb button? x: field, m. k: 1 blue, -1 red. */
export const canClimb = ({ game, spec, phase }, x, k) => !!spec.climb && !(game.up > 0 || game.hab > 3 || game.over) && (game.match ? phase.name === 'End game' : HALF_L - Math.abs(x) / IN < 140 && x * k < 0);
/** Cargo beside the driver stations. */
export const stock = ({ game, view, online }) => game.match ? online ? game.f.stocks : { blue: 11, red: 11, [view.team]: game.stock } : { blue: 12, red: 12 };
export { lowered };
