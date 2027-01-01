import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { DriveSim, DT, normal } from './drive.js';
import { ROBOTS, GROUPS, groupOf, robotById } from '#game/robots.js';
import { IN, HALF_L } from '#game/field.js';
import { makeScene } from './scene.js';
import { Game } from '#game/game.js';
import { read, rumble, onTap, whileDriving } from './input.js';
import { plan, fits, clash, home, place } from './room.js';
import { Mirror } from './mirror.js';
import { Online, canPlay } from './online.js';
import { cleanShip } from './net.js';
import { KEYS, PADS, sheet } from '#game/keys.js';
import { HAB, length } from '#game/climb.js';
import { menus } from './menu.js';

const $ = id => document.getElementById(id), KEY = 'deep-space-sim-3', FT = 0.3048;
const VIEW = { camera: 'Follow', team: 'blue', station: 2, turret: true, assist: false, sticks: 'field', ship: 'cargo', hold: 'panel', clock: true, robot: '254', spot: null, name: '', rumble: true, power: 60 };
const load = k => { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; /* no storage: start with the normal values */ } };
const saved = load(KEY), old = load('deep-space-sim-2'); // the version before kept its values under another name
const view = { ...VIEW, ...(old.view && { robot: old.view.robot ?? '254', team: old.view.team }), ...saved.view }, sets = saved.sets ?? old.sets ?? {}; view.ship = cleanShip(view.ship); // each robot keeps its own values
let spec = robotById(view.robot); const set = { ...normal(spec), ...sets[spec.id] };
const store = () => { sets[spec.id] = { ...set }; try { localStorage.setItem(KEY, JSON.stringify({ view, sets })); } catch { /* the same */ } changed(); };
let changed = () => {}; // tells the other players

const CAMERAS = ['Follow', 'Driver station', 'Top'];
// name, label, low, high, step, unit, note
const SLIDERS = [
  ['weight', 'Robot weight', 60, 125, 5, 'lb', 'Without battery and bumpers. The sim adds 28 lb for them.'],
  ['ratio', 'Drive ratio', 4.5, 9, 0.05, ': 1', '', 'swerve'],
  ['amps', 'Drive current limit', 30, 120, 5, 'A', 'Stator, each motor. Higher is quicker, until the wheels slip.', 'swerve'],
  ['turn', 'Turn speed', 180, 900, 10, '°/s'],
  ['steer', 'Module turn speed', 300, 1800, 50, '°/s', '', 'swerve'],
  ['grip', 'Carpet grip', 0.6, 1.5, 0.05, ''],
  ['ramp', 'Acceleration limit', 0, 40, 1, 'ft/s²', '0 = no limit from the software'],
  ['curve', 'Stick curve', 1, 3, 0.1, '', '1 is straight. Higher is finer near the middle.'],
  ['slow', 'Slow mode', 15, 80, 5, '%'],
];

await0();
async function await0() {
  await RAPIER.init();
  const sim = new DriveSim(RAPIER, set, spec), s = makeScene($('view')); s.team(view.team); s.use(spec); s.setWheels(sim);
  const game = new Game(sim, view.team); game.start = { ship: view.ship, hold: view.hold };
  const side = () => view.team === 'blue' ? 1 : -1, helpers = () => { game.autoAim = spec.turret ? view.turret : view.assist; }; helpers();
  const ground = (x, z) => { const h = sim.world.castRay(new RAPIER.Ray({ x: x * IN, y: 3, z: z * IN }, { x: 0, y: -1, z: 0 }), 4, true, undefined, 0x00010001, undefined, sim.body); return h ? (3 - h.timeOfImpact) / IN : 0; };
  // --- playing together. net: the line to the server, mirror: the running match, others: the robots of the other players
  let net = null, mirror = null; const others = new Map(), my = () => net?.room?.players.find(p => p.id === net.room.you), boss = () => !net || net.room?.host === net.room?.you;
  const mates = () => (net?.room?.players ?? []).filter(p => p.id !== net.room.you).map(p => { const r = robotById(p.robot); return { side: p.side, station: p.station, team: r.team, size: r.size, spot: p.spot ?? home(p.station) }; });
  const check = spot => { const at = fits(spot, view.team, spec.size, ground); return at && mates().some(o => clash(at, spec.size, place(o.spot, o.side), o.size)) ? null : at; }, spot = () => view.spot && check(view.spot) ? view.spot : home(view.station);
  const reset = () => { const p = fits(spot(), view.team, spec.size, ground); sim.reset(p.x * IN, p.z * IN, p.heading, p.y * IN + 0.002); last = now = pose(); };
  const field = () => { game.newField(view.clock); slow = false; reset(); };
  const pose = () => { const t = sim.body.translation(), r = sim.body.rotation(), j = game.j; return { p: new Vector3(t.x, t.y, t.z), q: new Quaternion(r.x, r.y, r.z, r.w), j: Object.values(j).map(v => v.at), x: game.up ? game.joints : null, c: game.panels.map(b => { if (b.where !== 'field') return null; const p = b.body.translation(); return [p.x, p.y, p.z]; }), b: game.balls.map(b => { if (b.where !== 'field') return null; const p = b.body.translation(); return [p.x, p.y, p.z]; }), o: [...others.values()].map(o => { const t = o.game.me, r = o.game.sim.body.rotation(), j = o.game.j; return { o, p: new Vector3(t.x, t.y, t.z), q: new Quaternion(r.x, r.y, r.z, r.w), j: Object.values(j).map(v => v.at), x: o.game.up ? o.game.joints : null }; }) }; };
  let last = pose(), now = last, bank = 0, before = performance.now(), fps = 60, slowed = 0, slow = false, hatch = false, feed = false, stats = false, noteUntil = 0, heard = null, jump = true;
  const say = t => { $('toast').textContent = t; $('toast').className = 'on'; noteUntil = performance.now() + 1300; };

  // --- pages, the last open one is on top. While one is open, a solo game stands still
  const PAGES = ['title', 'multi', 'room', 'robots', 'pause', 'panel'], page = () => PAGES.findLast(p => !$(p).hidden) ?? null; let started = false;
  const open = (id, on) => { $(id).hidden = !on; if (on) $(id).scrollTop = 0; const p = page(), menu = p && p !== 'pause'; $('hud').hidden = !!p; $('top').hidden = !menu; $('view').style.visibility = menu ? 'hidden' : ''; jump = true; };
  const only = id => { for (const p of PAGES) $(p).hidden = true; open(id ?? 'title', !!id); };
  whileDriving(() => !page());
  /** A setting with a few choices, all in view. */
  const option = (list, label, values, get, put, small, locked) => { const r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<span>${label}${small ? `<small>${small}</small>` : ''}</span><div class="seg" role="group" aria-label="${label}">${values.map(([v, t]) => `<button data-v="${v}" aria-pressed="${`${v}` === `${get()}`}">${t}</button>`).join('')}</div>`; for (const b of r.querySelectorAll('button')) { b.disabled = !!locked; b.onclick = () => { for (const o of b.parentNode.children) o.setAttribute('aria-pressed', o === b); put(b.dataset.v); store(); }; } list.append(r); };
  /** A setting with a slider. */
  const slider = (list, label, [lo, hi, step, unit], get, put, small, locked) => {
    const r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<label>${label}${small ? `<small>${small}</small>` : ''}</label><div class="slide"><input type="range" min="${lo}" max="${hi}" step="${step}" aria-label="${label}"><output></output></div>`; r.classList.toggle('locked', !!locked);
    const e = r.querySelector('input'), o = r.querySelector('output'), show = () => { o.textContent = `${+(+get()).toFixed(2)} ${unit}`; e.style.setProperty('--v', `${(get() - lo) / (hi - lo) * 100}%`); };
    e.disabled = !!locked; e.value = get(); show(); e.oninput = () => { put(+e.value); show(); store(); }; list.append(r);
  };
  const ON = [['off', 'Off'], ['on', 'On']], yes = v => v ? 'on' : 'off';
  const colors = () => { const c = ['var(--blue)', 'var(--red)']; if (view.team === 'red') c.reverse(); document.body.style.setProperty('--side', c[0]); document.body.style.setProperty('--other', c[1]); };
  /** The pose in the pictures. tools/port.mjs measures ported robots in the same one. */
  const posed = b => { b.climb(null); const r = b.spec, q = r.poses, p = q.r2 ?? q.h2 ?? q.r1 ?? q.h1; if (r.rig) b.set(...Object.keys(r.joints).map(k => p.ways[0].to[k])); else b.set(0, p.lift, p.arm, p.tilt - p.arm, 0, 0); const old = sim.robot, own = { ...sim.set }; sim.setRobot(r); b.setWheels(sim.modules, sim.radius); sim.setRobot(old, own); };
  const still = matchMedia('(prefers-reduced-motion: reduce)'), small = $('thumb');
  /** The robots on the pages turn slowly. */
  const turning = (p, t) => { const l = p === 'title' ? [{ canvas: $('big'), spec, back: '#020e12' }] : p === 'room' ? [{ canvas: net ? small : $('shot'), spec, back: '#0f262c' }] : p === 'robots' ? shown().map(c => ({ canvas: c.firstChild, spec: robotById(c.dataset.id), back: '#07181d', all: inGroup() })) : null; if (l) s.turntable(l, still.matches ? 0 : t * 0.0006, posed); };
  /** Builds lists again. The highlight stays on the same button. */
  const keep = f => { const e = document.activeElement, g = e.closest?.('[role=group]'), name = g ? `[role=group][aria-label="${g.getAttribute('aria-label')}"] [data-v="${e.dataset.v}"]` : e.getAttribute?.('aria-label') && !e.id ? `${e.tagName}[aria-label="${e.getAttribute('aria-label')}"]` : ''; f(); if (!e.isConnected) (name && $(page())?.querySelector(name) || $(page())?.querySelector('.go'))?.focus({ preventScroll: true }); };
  const draw = () => keep(() => {
    colors(); const d = $('general'); d.textContent = '';
    option(d, 'Camera', CAMERAS.map(k => [k, k]), () => view.camera, v => { view.camera = v; jump = true; });
    option(d, 'Driving direction', [['field', 'Field'], ['robot', 'Robot']], () => view.sticks, v => { view.sticks = v; }, 'Field: W always drives away from you. Robot: W drives where the robot looks.');
    if (spec.turret) option(d, 'Turret aims by itself', ON, () => yes(view.turret), v => { view.turret = v === 'on'; helpers(); });
    else option(d, 'Turn to the goal by itself', ON, () => yes(view.assist), v => { view.assist = v === 'on'; helpers(); });
    if (set.drive === 'swerve') option(d, 'Hold heading', ON, () => yes(set.hold), v => { set.hold = v === 'on'; sim.configure(set); }, 'The robot keeps its direction when you do not turn it.');
    const list = $('rows'); list.textContent = '';
    option(list, 'Drivetrain', [['swerve', 'Swerve'], ['tank', sim.tankDrive.low ? 'Tank, 2 speeds' : 'Tank']], () => set.drive, v => { set.drive = v; sim.configure(set); s.setWheels(sim); draw(); });
    for (const [name, label, lo, hi, step, unit, text, only] of SLIDERS) {
      if (only && only !== set.drive) continue;
      slider(list, label, [lo, hi, step, unit], () => set[name], v => { set[name] = v; sim.configure(set); }, text);
    }
    const c = $('shake'), shake = () => { if (view.rumble) rumble(view.power / 100, true); }; c.textContent = '';
    option(c, 'Rumble', ON, () => yes(view.rumble), v => { view.rumble = v === 'on'; shake(); draw(); }, 'The controller shakes when the robot takes a game piece, from the floor or from the station.');
    slider(c, 'Rumble strength', [10, 100, 5, '%'], () => view.power, v => { view.power = v; shake(); }, '', !view.rumble);
    $('about').textContent = `${spec.rig ? `${spec.team} ${spec.robot}. ${spec.pub}` : `${spec.team} ${spec.robot}. From the team: ${spec.pub[0].toLowerCase() + spec.pub.slice(1)}`} The rest is guessed.${spec.real === set.drive ? '' : ` The real robot had ${spec.real} drive.`}`;
    setup();
  });
  /** The setup of the match. */
  const setup = () => keep(() => {
    $('team').textContent = spec.team; $('by').textContent = spec.by; $('line').textContent = under(spec);
    for (const b of $('sides').children) { b.classList.toggle('now', b.dataset.side === view.team); b.setAttribute('aria-pressed', b.dataset.side === view.team); }
    const o = $('options'); o.textContent = '';
    if (!net) option(o, 'Driver station', [[1, 1], [2, 2], [3, 3]], () => view.station, v => { view.station = +v; spotted(); });
    if (!spec.only) option(o, 'Robot starts with', [['panel', 'Hatch panel'], ['cargo', 'Cargo']], () => view.hold, v => { view.hold = game.start.hold = v; });
    for (const k of view.team === 'red' ? ['red', 'blue'] : ['blue', 'red']) option(o, `${k === 'red' ? 'Red' : 'Blue'} cargo ship`, [['cargo', 'Cargo'], ['panels', 'Null panels']], () => view.ship[k], v => { view.ship[k] = v; if (net) net.say({ k: 'ship', side: k, ship: v }); }, 'The six bays on its sides start with this.', !boss() && k !== view.team);
    option(o, 'Game clock', ON, () => yes(view.clock), v => { view.clock = v === 'on'; if (net) net.say({ k: 'clock', on: view.clock }); }, view.clock ? '' : 'Off: practice without an end', !boss());
    lobby(); spotted();
  });
  const cards = [], map = plan($('plan'), { get: () => ({ spot: spot(), side: view.team, size: spec.size, team: spec.team, station: view.station, others: mates() }), set: v => { view.spot = v; store(); spotted(false); }, check });
  const spotted = (again = true) => { if (again) map.draw(); const ok = fits(spot(), view.team, spec.size, ground)?.legal; $('legal').textContent = ok ? '' : 'Not a legal match start: the robot must be on the HAB platform.'; $('legal').className = ok ? '' : 'off'; };
  const tab = name => { for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.tab === name); for (const e of document.querySelectorAll('.tab')) e.hidden = e.id !== name; $('copy').hidden = $('defaults').hidden = name !== 'robot'; $('panel').scrollTop = 0; };
  const settings = name => { if (name) tab(name); open('panel', true); $('tabs').querySelector('[aria-selected=true]').focus({ preventScroll: true }); };
  const pause = () => { // in a game with others it goes on behind the menu
    $('ptitle').textContent = net ? 'Menu' : 'Paused'; $('who').textContent = `${view.team === 'blue' ? 'Blue' : 'Red'} alliance, ${spec.team} ${spec.by}`; $('again').hidden = !boss(); $('leave').textContent = !net ? 'Back to singleplayer' : boss() ? 'Back to the room' : 'Leave the match'; $('quit').textContent = net ? 'Leave the room' : 'Title screen'; open('pause', true); $('hide').focus({ preventScroll: true });
  };
  const again = () => { if (net) { if (boss()) net.say({ k: 'start' }); else say('Only the host can restart'); return; } field(); only(); say('New game'); };
  const leave = () => { if (net) net.say({ k: boss() ? 'lobby' : 'out' }); else room(); };
  const room = () => { started = false; only('room'); draw(); $('room').scrollTop = 0; $('start').focus({ preventScroll: true }); };
  const title = () => { started = false; only('title'); draw(); $('solo').focus({ preventScroll: true }); }, multi = text => { started = false; only('multi'); draw(); $('trouble').textContent = text ?? ''; $(canPlay ? 'create' : 'mback').focus({ preventScroll: true }); };
  const start = () => { if (net) { if (!$('start').disabled) net.say({ k: net.room?.playing ? 'drop' : 'start' }); return; } started = true; only(); field(); };
  // --- playing together
  const mine = () => ({ name: view.name, robot: spec.id, set, hold: view.hold, spot: view.spot }); let told = 0; changed = () => { if (net) { clearTimeout(told); told = setTimeout(() => net?.room && net.say({ k: 'me', ...mine() }), 80); } };
  const seat = (side, station) => net.say({ k: 'seat', side, station });
  // The host drags players to any seat of both alliances, or chooses a player and then a seat. picked: the player who was chosen
  let picked = null, drag = null; const can = p => net?.room?.host === net?.room?.you && !net.room.playing && !!p, move = (id, side, station) => { picked = null; net.say({ k: 'move', id, side, station }); lobby(); };
  const over = (x, y) => { const e = document.elementsFromPoint(x, y).find(e => e.closest('#seats')), to = e?.closest('.seat'), ally = e?.closest('.ally'); if (to) return { e: to, side: to.dataset.side, station: +to.dataset.n }; if (!ally) return null; const n = [1, 2, 3].find(n => !net.room.players.some(p => p.side === ally.dataset.side && p.station === n)); return n ? { e: ally.querySelector(`[data-n="${n}"]`), side: ally.dataset.side, station: n } : null; };
  const grabs = (b, p) => { b.onpointerdown = e => { if (e.button) return; drag = { id: p.id, x: e.clientX, y: e.clientY, b, ghost: null }; }; };
  const dropped = () => { drag?.ghost?.remove(); drag = null; document.body.classList.remove('dragging'); for (const e of document.querySelectorAll('.seat.to')) e.classList.remove('to'); };
  addEventListener('pointermove', e => {
    if (!drag) return; if (!net?.room || net.room.playing) return dropped(); if (!drag.ghost) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; const r = drag.b.getBoundingClientRect(), g = drag.ghost = drag.b.cloneNode(true); g.classList.add('ghost', drag.b.dataset.side); g.style.width = `${r.width}px`; drag.dx = drag.x - r.left; drag.dy = drag.y - r.top; document.body.append(g); document.body.classList.add('dragging'); picked = null; lobby(); }
    drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px,${e.clientY - drag.dy}px) rotate(-1.5deg)`; const to = over(e.clientX, e.clientY)?.e; for (const s of document.querySelectorAll('.seat')) s.classList.toggle('to', s === to);
  });
  addEventListener('pointerup', e => { if (!drag) return; const { id, ghost } = drag, to = ghost && over(e.clientX, e.clientY); dropped(); if (to) move(id, to.side, to.station); else if (ghost) lobby(); }); addEventListener('pointercancel', dropped);
  const lobby = () => {
    const g = net?.room; $('room').classList.toggle('online', !!g); $('invites').hidden = $('seats').hidden = !g; if (!g) $('moves').hidden = true; $(g ? 'right' : 'left').prepend($('mine')); if (g) $('right').prepend($('right').querySelector('.field')); $(g ? 'left' : 'right').append($('match'));
    $('heading').innerHTML = g ? `<small>Room code</small>${g.code}` : 'Single player'; $('rback').textContent = g ? 'Leave' : 'Back'; $('rback').dataset.b = g ? '' : 'B'; $('start').disabled = !!g && !g.playing && !boss(); $('start').textContent = !g || boss() && !g.playing ? 'Start match' : g.playing ? 'Join match' : 'Waiting for host';
    if (!g) return; if (!g.players.some(p => p.id === picked)) picked = null; const list = $('seats'); list.textContent = ''; $('moves').hidden = !boss() || g.playing; $('moves').textContent = picked === null ? 'You are the host: drag a player to any seat. Or press a player, then a seat.' : `Press a seat for ${g.players.find(p => p.id === picked).name}.`;
    for (const side of ['red', 'blue']) {
      const name = side === 'red' ? 'Red' : 'Blue', card = document.createElement('div'); card.className = `card ally ${side}`; card.dataset.side = side; card.innerHTML = `<header>${name} alliance<span>${g.players.filter(p => p.side === side).length}/3</span></header>`; list.append(card);
      for (const n of [1, 2, 3]) {
        const p = g.players.find(p => p.side === side && p.station === n), free = can(p) || !p, b = document.createElement(free ? 'button' : 'div'), add = (tag, text, c = '') => { const e = document.createElement(tag); e.className = c; e.textContent = text; b.append(e); }; b.className = `seat${p ? '' : ' free'}${p?.id === g.you ? ' me' : ''}${p && !p.here ? ' away' : ''}${can(p) ? ' grab' : ''}${p && (picked === p.id || drag?.ghost && drag.id === p.id) ? ' picked' : ''}`; b.dataset.side = side; b.dataset.n = n;
        add('span', p ? p.name.slice(0, 1) : '', 'face'); add('b', p ? p.name : 'Open'); if (p) add('em', robotById(p.robot).team);
        add('small', [`${name} ${n}`, p?.id === g.host && 'host', p?.id === g.you && 'you', p && !p.here && 'offline', p?.here && p.best !== null && `${p.best} points`].filter(Boolean).join(', ')); const who = g.players.find(o => o.id === picked);
        if (can(p)) { grabs(b, p); b.setAttribute('aria-label', `Seat ${side} ${n}, ${p.name}`); b.setAttribute('aria-pressed', picked === p.id); b.onclick = () => { if (who && who !== p) return move(who.id, side, n); picked = who === p ? null : p.id; keep(lobby); }; }
        else if (!p) { b.setAttribute('aria-label', who ? `Seat ${side} ${n}, free: put ${who.name} here` : `Seat ${side} ${n}, free`); b.onclick = () => who ? move(who.id, side, n) : seat(side, n); } card.append(b);
      }
    }
  };
  const endMatch = () => { if (!mirror) return; mirror.end(); mirror = null; others.clear(); started = false; field(); };
  const line = {
    room: g => { // who is in, and what they chose
      const me = my(); if (me.side !== view.team || me.station !== view.station) { if (net.seated) view.spot = null; view.team = me.side; view.station = me.station; s.team(me.side); game.side = me.side; } net.seated = true; view.ship = game.start.ship = { ...g.ship }; view.clock = g.clock; game.id = g.you; history.replaceState(null, '', '#' + g.code);
      for (const p of g.players) { const o = others.get(p.id); if (o && o.set !== JSON.stringify(p.set)) { o.set = JSON.stringify(p.set); o.game.sim.configure(p.set); o.bot.setWheels(o.game.sim.modules, o.game.sim.radius); } }
      if (mirror && !me.plays || !mirror && !['room', 'robots', 'panel'].includes(page())) { endMatch(); room(); } else if (!mirror) { colors(); setup(); }
    },
    go: m => { // a match starts, or this player joins one
      if (mirror?.num === m.num && m.plays) return; if (mirror) mirror.end(); others.clear(); mirror = null; if (!m.plays) return; game.newField(m.match); slow = false; started = true; heard = null; count = 0; clearTimeout(told);
      mirror = new Mirror(game.f, game, {
        send: i => net.say(i),
        puppet: id => { const p = net.room.players.find(p => p.id === id); if (!p) return null; const r = robotById(p.robot), g = new Game(new DriveSim(RAPIER, p.set, r, sim.world), p.side, game.f, id); others.set(id, { game: g, set: JSON.stringify(p.set), bot: s.extra(r, p.side, p.name, g.sim) }); return g; },
        gone: g => { const o = others.get(g.id); if (o) { s.drop(o.bot); others.delete(g.id); } },
      }); mirror.num = m.num; mirror.start = m.first; only(); last = now = pose();
    },
    s: m => mirror?.take(m, net.ping / 2000), err: m => { say(m.text); $('trouble').textContent = ''; }, lost: () => say('Connection lost, trying again'), back: () => say('Connected again'),
    end: text => { net = null; endMatch(); history.replaceState(null, '', location.pathname); multi(text); },
  };
  const join = code => { if (net) return; $('trouble').textContent = code ? 'Looking for the room' : 'Making a room'; net = new Online({ ...mine(), code, side: view.team, station: view.station, ship: view.ship, clock: view.clock }, { ...line, room: g => { $('trouble').textContent = ''; line.room(g); } }); };
  const faces = () => { for (const e of document.querySelectorAll('.driver .face')) e.textContent = (view.name || 'Driver').slice(0, 1); for (const e of document.querySelectorAll('input.name')) if (e !== document.activeElement) e.value = view.name; }; faces();
  for (const e of document.querySelectorAll('input.name')) { e.oninput = () => { view.name = e.value.trim(); faces(); store(); }; e.onkeydown = k => { if (k.key === 'Enter') e.blur(); }; }
  $('create').onclick = () => join(); $('enter').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (c.length === 4) join(c); else $('trouble').textContent = 'A room code has 4 letters'; };
  const clip = (id, what, name) => { $(id).onclick = async () => { try { await navigator.clipboard.writeText(what()); $(id).textContent = 'Copied'; setTimeout(() => { $(id).textContent = name; }, 1500); } catch { prompt('Send this to the others', what()); } }; }; clip('invite', () => location.href, 'Copy link'); clip('copycode', () => net?.room?.code ?? '', 'Copy code');
  if (!canPlay) { for (const e of [$('create'), ...$('enter').children]) e.disabled = true; }
  const online = () => multi(canPlay ? '' : 'To play together, open the sim from its web address. This file plays alone.');
  const team = v => { if (net) { const n = [view.station, 2, 1, 3].find(n => !net.room?.players.some(p => p.side === v && p.station === n)); if (n && v !== view.team) seat(v, n); return; } view.team = v; s.team(v); game.side = v; store(); draw(); };
  tab('drive'); for (const b of $('tabs').children) b.onclick = () => tab(b.dataset.tab); for (const b of $('sides').children) b.onclick = () => team(b.dataset.side);
  $('open').onclick = () => { $('open').blur(); pause(); }; $('hide').onclick = () => only(); $('again').onclick = again; $('leave').onclick = leave; $('quit').onclick = () => net ? net.leave() : title(); $('start').onclick = start;
  const back = () => { open('panel', false); ({ title: $('tset'), room: $('start'), pause: $('hide') })[page()]?.focus({ preventScroll: true }); }; $('pback').onclick = back; for (const [id, name] of [['rset', 'drive'], ['rkeys', 'keys'], ['tset', 'drive'], ['tkeys', 'keys'], ['pset', 'drive']]) $(id).onclick = () => settings(name);
  $('solo').onclick = room; $('multiplayer').onclick = online; $('mback').onclick = () => { title(); $('multiplayer').focus({ preventScroll: true }); }; const exit = () => net ? net.leave() : title(); $('rback').onclick = exit; $('brand').onclick = () => { if (!net && !started) title(); };
  $('keys').innerHTML = sheet(KEYS); $('pads').insertAdjacentHTML('beforeend', sheet(PADS));
  $('respot').onclick = () => { view.spot = null; store(); spotted(); };
  $('defaults').onclick = () => { Object.assign(set, normal(spec)); sim.configure(set); s.setWheels(sim); draw(); store(); say('Normal values'); };
  $('copy').onclick = async () => { const t = JSON.stringify(set); try { await navigator.clipboard.writeText(t); say('Values copied'); } catch { prompt('Copy these values', t); } };
  // --- robot selection
  const choose = id => {
    store(); spec = robotById(id); view.robot = id; for (const k in set) delete set[k]; Object.assign(set, normal(spec), sets[id]);
    sim.setRobot(spec, set); game.use(); helpers(); s.use(spec); s.setWheels(sim); field(); open('robots', false); draw(); store(); $('start').focus({ preventScroll: true });
  };
  // the list shows one group at a time: the robots of teams, or a set of ported ones
  let group = groupOf(spec); const under = r => r.kind ?? r.robot, inGroup = () => ROBOTS.filter(r => groupOf(r) === group), shown = () => cards.filter(c => !c.hidden);
  const showGroup = g => { group = g; for (const c of cards) c.hidden = groupOf(robotById(c.dataset.id)) !== g; for (const b of $('groups').children) b.setAttribute('aria-pressed', b.dataset.v === g); $('many').textContent = shown().length; };
  const turnGroup = n => () => swapGroup(GROUPS[(GROUPS.indexOf(group) + n + GROUPS.length) % GROUPS.length]), swapGroup = g => { if (g === group) return; showGroup(g); const c = shown().find(c => c.dataset.id === spec.id) ?? shown()[0]; mark(c.dataset.id); $('robots').scrollTop = 0; c.focus({ preventScroll: true }); };
  let marked = null; // the robot whose data is on the right; Drive takes it
  const mark = id => {
    marked = robotById(id); const r = marked, v = speed(r), rows = [['cargo', 'r'], ['panels', 'h']].map(([what, k]) => [what, ['low', 'middle', 'high'].filter((_, i) => r.poses[k + (i + 1)])]).filter(([, l]) => l.length), same = r.rig && rows.length === 2 && `${rows[0][1]}` !== `${rows[1][1]}` ? rows : [['', rows[0][1]]], bar = (k, t, part) => `<div><dt>${k}</dt><dd>${t}</dd>${part === undefined ? '' : `<span class="bar" style="--v:${Math.round(Math.min(1, part) * 100)}%"></span>`}</div>`;
    cards.forEach(c => { c.classList.toggle('now', c.dataset.id === id); c.setAttribute('aria-pressed', c.dataset.id === id); }); $('drivethis').textContent = `Drive ${r.team}`;
    $('spec').innerHTML = `<div class="card id"><p>Robot<span>${view.team === 'blue' ? 'Blue' : 'Red'} alliance</span></p><div><strong>${r.team}</strong><b>${r.by}</b><i>${under(r)}</i></div></div><div class="card bars"><h2>Spec</h2><dl>${bar('Speed', `${v.toFixed(1)} ft/s, ${r.set.drive}`, v / 20)}${same.map(([what, l]) => bar(what ? `Rocket, ${what}` : 'Rocket', l.length === 1 ? `${l[0]} only` : l.join(', '), l.length / 3)).join('')}${bar('Weight', `${r.set.weight} lb`, r.set.weight / 125)}${bar('Scores to', r.scores)}${bar('From the floor', !r.rig ? r.disc ? 'cargo and panels' : 'cargo' : r.disc ? 'panels' : r.mouth ? 'cargo' : 'nothing')}${bar('Climb', r.climb ? `level ${r.climb.level}, about ${Math.round(r.climb.hold ? r.climb.steps[r.climb.hold].t : length(r.climb))} s` : 'no', r.climb ? r.climb.level / 3 : 0)}${r.only ? bar('Takes', r.only === 'panel' ? 'only hatch panels' : 'only cargo') : ''}</dl><p>${r.line}</p>${r.good ? `<p><b>Good</b> ${r.good}</p>` : ''}${r.weak ? `<p><b>Weak</b> ${r.weak}</p>` : ''}<p><b>Climb</b> ${r.climb ? r.climb.text ?? `Like the climber of the block CAD. The time is an estimate.${r.climb.hold ? ' Then it can lift a partner: the partner drives on the forks, and you hold the button again.' : ''}` : 'None. It can park on the HAB.'}</p></div>`;
  };
  const pick = () => { open('robots', true); showGroup(groupOf(spec)); mark(spec.id); const c = cards.find(c => c.dataset.id === spec.id); c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'nearest' }); };
  $('change').onclick = pick; $('back').onclick = () => { open('robots', false); $('change').focus({ preventScroll: true }); }; $('drivethis').onclick = () => choose(marked.id);
  const speed = r => { const old = sim.robot, own = { ...sim.set }; sim.setRobot(r); const v = sim.motor().free / FT; sim.setRobot(old, own); return v; };
  const buildCards = () => { ROBOTS.forEach(r => { const b = document.createElement('button'); b.className = 'robot'; b.dataset.id = r.id; b.innerHTML = `<canvas aria-hidden="true"></canvas><span><strong>${r.team}</strong><b>${r.by}</b>${under(r)}</span>`; b.onclick = () => mark(r.id); b.ondblclick = () => choose(r.id); b.onfocus = () => mark(r.id); cards.push(b); $('cards').append(b); }); $('groups').hidden = GROUPS.length < 2; for (const g of GROUPS) { const b = document.createElement('button'); b.dataset.v = b.textContent = g; b.onclick = () => swapGroup(g); $('groups').append(b); } showGroup(group); };
  // --- keys and buttons. The same one does something else on each page
  const tap = (codes, drive, menus = {}) => { for (const c of codes.split(' ')) onTap(c, e => { const p = page(); p ? menus[p]?.(e) : drive?.(e); }); };
  const mode = on => { if (spec.only) return say(`This robot only takes ${spec.only === 'panel' ? 'hatch panels' : 'cargo'}`); hatch = on; say(on ? 'Hatch panels' : 'Cargo'); }, panels = () => (spec.only ? spec.only === 'panel' : hatch), swap = () => { if (panels()) return say('Only for cargo'); if (!spec.poses.load) return say('This robot takes cargo from the floor'); if (!spec.poses.floor) return say('This robot takes cargo from the station'); feed = !feed; say(feed ? 'Intake: station' : 'Intake: floor'); };
  const go = name => () => { const n = name === 'stow' ? name : game.toggle(name); if (mirror) mirror.press(n); else if (!game.over) game.choose(n); };
  const turnTab = n => () => { const l = [...$('tabs').children], i = l.findIndex(b => b.getAttribute('aria-selected') === 'true'), b = l[(i + n + l.length) % l.length]; tab(b.dataset.tab); b.focus({ preventScroll: true }); };
  const menu = menus({ page, plan: $('plan'), turn: a => map.turn(a), move: (x, y) => { const p = spot(), k = side(); map.move(p.d + k * x, p.z + k * y); } }), every = f => Object.fromEntries(PAGES.map(p => [p, f]));
  const take = e => { if (!cards.includes(document.activeElement)) return false; e?.preventDefault?.(); choose(document.activeElement.dataset.id); return true; };
  const out = () => { if (!menu.release()) ({ pause: () => only(), panel: back, robots: () => $('back').click(), multi: () => { if (!net) $('mback').click(); }, room: () => { if (!net) title(); } })[page()]?.(); };
  tap('Digit1 KeyU', go('r1')); tap('Digit2 KeyI', go('r2')); tap('Digit3 KeyO', go('r3')); tap('Digit4 KeyP', go('ship')); tap('KeyZ', () => mode(!hatch)); tap('KeyX', swap);
  tap('PadA', go('r1'), { ...every(menu.press), robots: () => take() || menu.press() }); tap('PadB', go('r2'), every(out)); tap('PadY', go('r3'), { room: pick }); tap('PadX', go('ship'), { room: () => team(view.team === 'blue' ? 'red' : 'blue') });
  tap('PadDown', () => mode(!hatch)); tap('PadRight', swap); tap('PadLeft', go('stow')); tap('PadL', null, { panel: turnTab(-1), robots: turnGroup(-1) }); tap('PadR', null, { panel: turnTab(1), robots: turnGroup(1) });
  tap('Space KeyK PadScore', () => mirror ? mirror.press('!') : game.shoot());
  tap('KeyR PadStart', again, { pause: again, room: e => e.pad && start() });
  tap('Escape PadBack', pause, every(out));
  tap('Enter', null, { room: () => { if (!/^BUTTON$/.test(document.activeElement.tagName) && document.activeElement !== $('plan')) start(); }, robots: take });
  tap('KeyV PadCamera', () => { view.camera = CAMERAS[(CAMERAS.indexOf(view.camera) + 1) % CAMERAS.length]; jump = true; store(); draw(); say(view.camera); });
  tap('KeyG PadUp', () => { if (sim.tank && sim.tankDrive.low) { sim.gear = !sim.gear; say(sim.gear ? 'High gear' : 'Low gear'); } });
  tap('KeyY', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); });
  tap('KeyB PadSlow', () => { slow = !slow; }); tap('Period', () => { stats = !stats; });

  // --- cameras
  const eye = new Vector3(), look = new Vector3(), e1 = new Vector3(), l1 = new Vector3(); let turned = -1e4;
  const aim = (p, dt) => {
    const k = side(), c = s.camera;
    if (game.up) turned = performance.now(); const swing = performance.now() - turned < 900;
    if (view.camera === 'Follow' && game.up) { const z = p.z > 0 ? -1 : 1; e1.set(p.x + k * 3.3, p.y + 1.5, p.z + z * 2.5); l1.set(p.x + k * 0.1, p.y + 0.35, p.z); } // the climb is seen from the field: behind the robot is the wall
    else if (view.camera === 'Follow') { // stays inside the walls and off the rockets; close to the wall it looks further ahead
      const tall = game.poses[game.pose].aim ? Math.max(0, Math.max(s.grip.getWorldPosition(put).y, s.plate.getWorldPosition(put).y) - 1.1) : 0, far = p.x - k * (3.1 + tall * 0.9), wall = HALF_L * IN - 0.25, x = Math.max(-wall, Math.min(wall, far)), lost = Math.abs(far - x);
      e1.set(x, p.y + 2.3 + Math.max(lost * 0.1, lost * 0.55 - 0.7) + tall * 0.35, Math.max(-2.4, Math.min(2.4, p.z))); l1.set(p.x + k * (1.1 + Math.min(1.6, lost) * 0.3), p.y + 0.25 + tall * 0.75, p.z);
    }
    else if (view.camera === 'Driver station') { e1.set(-k * (HALF_L * IN + 0.75), 1.68, k * (view.station - 2) * 1.82); l1.set(p.x * 0.75, 0.5, p.z * 0.6); }
    else { e1.set(-k * 0.01, 21.5, 0); l1.set(0, 0, 0); }
    const f = jump ? 1 : 1 - Math.exp(-dt * (view.camera === 'Follow' && !swing ? 14 : 5)); jump = false;
    eye.lerp(e1, f); look.lerp(l1, f); c.fov = view.camera === 'Top' ? 46 : 58; c.updateProjectionMatrix(); c.position.copy(eye); c.lookAt(look);
  };

  // --- loop. The clock of the match is the clock of the physics: a slow computer makes the sim slower, never the times wrong
  const P = new Vector3(), Q = new Quaternion(), P2 = new Vector3(), Q2 = new Quaternion(); let count = 0;
  let input = read(1); const put = new Vector3(), to = new Vector3(), text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  const Y = new Vector3(0, 1, 0), dir = new Vector3(), turn = new Quaternion();
  /** Draws one game piece. A piece that changes hands glides over instead of jumping. */
  const show = (m, b, was, is, f, t) => {
    const u = m.userData; m.visible = b.where !== 'none'; if (!m.visible) { u.where = 'none'; return; }
    const cargo = b.kind === 'cargo', at = b.bay;
    if (b.where === 'field') { const c = is ?? was; if (c) to.set(...(was ?? c)).lerp(put.set(...c), f); if (mirror) { const i = (cargo ? 0 : game.balls.length) + b.i, o = mirror.off; to.x += o[i * 3]; to.y += o[i * 3 + 1]; to.z += o[i * 3 + 2]; } const r = b.body.rotation(); turn.set(r.x, r.y, r.z, r.w); }
    else if (b.where === 'held') { const h = b.owner === game ? s : others.get(b.owner?.id)?.bot; if (!h) { m.visible = false; return; } const under = !!h.low && b.owner.pose === 'floor', g = under ? h.low : cargo ? h.grip : h.plate; if (!under && u.under) { u.from = m.position.clone(); u.t = t; u.slow = 350; } u.under = under; g.getWorldPosition(to); g.getWorldQuaternion(turn); }
    else if (cargo) to.set(...at.rest.map(v => v * IN));
    else { to.set(...at.at.map((v, i) => (v + at.n[i] * 0.35) * IN)); turn.setFromUnitVectors(Y, dir.set(...at.n)); }
    if (!cargo) { const mat = s.discMat[b.null ? 1 : 0]; if (m.material !== mat) m.material = mat; }
    if (u.where !== b.where) { u.from = u.where && u.where !== 'none' && (b.where !== 'field' || u.where === 'bay') ? m.position.clone() : null; u.t = t; u.where = b.where; u.slow = 0; if (b.where !== 'held') u.under = false; }
    const k = u.from ? Math.min(1, (t - u.t) / (b.where === 'bay' ? 280 : u.slow || 110)) : 1; if (k < 1) m.position.lerpVectors(u.from, to, k); else m.position.copy(to);
    m.quaternion.copy(turn);
  };
  const pieces = (f, t) => { game.balls.forEach((b, i) => show(s.cargo[i], b, last.b[i], now.b[i], f, t)); game.panels.forEach((b, i) => show(s.panels[i], b, last.c[i], now.c[i], f, t)); };
  const board = () => { const you = view.team, them = you === 'blue' ? 'red' : 'blue'; text('you', '' + sum(you)); text('them', '' + sum(them)); text('ptime', $('clock').textContent); text('pphase', $('under').textContent || 'Time'); };
  const sum = a => game.score[a] + game.f.hab(a), between = (a, b, f) => a && b ? Object.fromEntries(Object.keys(b).map(k => [k, a[k] + (b[k] - a[k]) * f])) : b; // the climber between two steps
  let felt = null; const feel = () => { if (game.caught === felt) return; felt = game.caught; if (felt && view.rumble) rumble(view.power / 100); };
  const frame = t => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, Math.max(0, (t - before) / 1000)); before = t; if (dt < 0.2) fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05; if (t > noteUntil) $('toast').className = '';
    input = read(set.curve); const k = side(), here = page(); menu.pad(input.nav, dt, t); if (here) turning(here, t);
    if (here === 'room' && input.spin) map.turn(input.spin * dt * 120); // J and L turn the robot on the small field
    if (mirror) { // the others go on while a page is open
      const open = !!page(), sign = sim.tank || view.sticks === 'robot' ? 1 : k, i = open ? {} : { x: input.x * sign, z: input.y * sign, turn: sim.tank && !input.turn ? -input.y : input.turn, intake: input.intake, align: input.align, climb: input.climb, slow, robot: view.sticks === 'robot' };
      const f = mirror.run(dt, { x: 0, z: 0, turn: 0, ...i, gear: sim.gear, auto: game.autoAim, hatch, feed }, () => { last = pose(); }); feel(); now = pose(); bank = f * DT; if (last.o.length !== now.o.length) last = now;
      const n = Math.ceil((mirror.start - mirror.tick) / 60); if (mirror.synced && n !== count) { count = n; if (n > 0 && n < 4) say('' + n); else if (n === 0) say('Go'); } if (open && page() !== 'pause') return;
    } else {
      if (page()) { bank = 0; if (page() === 'pause') { s.render(); board(); } return; }
      const own = view.sticks === 'robot', sign = sim.tank || own ? 1 : k;
      if (input.x || input.y || input.turn || input.intake || input.align || input.climb || game.pose !== 'stow') game.go();
      game.setMode(hatch, feed); game.intake(input.intake); game.setAlign(input.align); game.setClimb(input.climb, Math.hypot(input.x, input.y) > 0.5 || Math.abs(input.turn) > 0.5); sim.drive({ x: input.x * sign, z: input.y * sign, turn: sim.tank && !input.turn ? -input.y : input.turn, slow, robot: own });
      bank += dt; if (bank > 0.1) { slowed = t; bank = 0.1; }
      if (bank >= DT) { while (bank >= DT) { if (bank < 2 * DT) last = pose(); game.step(); bank -= DT; } feel(); now = pose(); }
    }
    P.lerpVectors(last.p, now.p, bank / DT); Q.slerpQuaternions(last.q, now.q, bank / DT); if (mirror && game.off) { P.add(P2.set(...game.off.p)); Q.premultiply(Q2.set(...game.off.q)); } s.robot.position.copy(P); s.robot.quaternion.copy(Q);
    const f = bank / DT; s.climb(between(last.x, now.x, f)); s.setPose(...now.j.map((v, i) => last.j[i] + (v - last.j[i]) * f)); s.robot.updateMatrixWorld(true);
    now.o.forEach((n, i) => { const { bot, game: g } = n.o, l = last.o[i]?.o === n.o ? last.o[i] : n, at = bot.group.position.lerpVectors(l.p, n.p, f); bot.group.quaternion.slerpQuaternions(l.q, n.q, f); if (g.off) { at.add(P2.set(...g.off.p)); bot.group.quaternion.premultiply(Q2.set(...g.off.q)); } bot.climb(between(l.x, n.x, f)); bot.set(...n.j.map((v, i) => l.j[i] + (v - l.j[i]) * f)); bot.placeWheels(g.sim.modules); bot.tag.position.set(at.x, at.y + 1.35, at.z); bot.group.updateMatrixWorld(true); });
    pieces(f, t);
    const ready = game.ready, goal = game.held || game.pose === 'load' || game.pose === 'hload' ? game.aimed : null, open = goal?.bays && !game.covered(goal); s.ring.visible = !!goal;
    if (goal) { const bay = goal.kind === 'top'; s.ring.position.set(...goal.at.map((v, i) => (v + goal.n[i] * 2 + (bay && i === 1 ? 7 : 0)) * IN)); s.ring.rotation.y = Math.atan2(goal.n[0], goal.n[2]); s.ring.material.color.set(open ? '#f2a516' : ready ? '#1fc48c' : '#ffffff'); }
    s.placeWheels(sim); aim(P, dt); s.render();
    if (game.event && game.event !== heard) { heard = game.event; say(heard.text); }
    const ph = game.phase, left = Math.ceil(ph.left); text('blue', '' + sum('blue')); text('red', '' + sum('red')); text('mph', (sim.speed / FT).toFixed(1));
    text('clock', game.match ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Practice'); text('under', game.over ? 'Match over' : !game.match ? '' : mirror && !mirror.going ? 'Get ready' : !mirror && !game.running ? 'Move to start' : ph.name); board(); $('board').classList.toggle('late', game.match && ph.name === 'End game');
    text('cycle', game.cycle ? `Last cycle ${game.cycle.toFixed(1)} s` : ''); $('cycle').hidden = !game.cycle; s.around.stock(game.match ? mirror ? game.f.stocks : { blue: 11, red: 11, [view.team]: game.stock } : { blue: 12, red: 12 }); const time = $('clock').textContent; s.around.roof.visible = view.camera !== 'Top'; s.around.show({ side: view.team, station: view.station, seats: [{ side: view.team, station: view.station, team: spec.team }, ...(mirror ? mates() : [])], time: game.match ? time : '', on: (mirror ? mirror.going : game.running) && !game.over, inside: view.camera === 'Driver station' });
    { const h = panels(), st = game.feeds; text('what', h ? 'Hatch panels' : 'Cargo'); $('mode').classList.toggle('on', h); $('feed').hidden = h || !spec.poses.load; text('from', st ? 'Station' : 'Floor'); $('feed').classList.toggle('on', st); $('mode').classList.toggle('fixed', !!spec.only); $('feed').classList.toggle('fixed', !!spec.rig && !spec.poses.floor); } $('fps').hidden = !stats; if (stats) text('fps', `${fps.toFixed(0)} fps`);
    text('pose', game.poses[game.pose].name + (!game.held ? ', empty' : game.held.kind === 'panel' ? ', panel' : ', cargo')); $('ready').hidden = !ready; text('ready', open ? 'Ready, but no panel' : 'Ready'); $('ready').className = open ? 'warn' : '';
    const n = sim.tank && sim.tankDrive.low ? (sim.gear ? 'High gear' : 'Low gear') : '', c = spec.climb, top = c && (c.hang ? c.hold ? c.steps[c.hold].t : length(c) : Infinity), mode = game.up && game.up < top - 1e-3 ? `Climb ${Math.round(game.up / length(c) * 100)} %` : game.hab ? `HAB level ${HAB.indexOf(game.hab)}, +${game.hab}` : game.up ? `On level ${c.level}` : game.climbs ? 'Lining up' : game.pilot ? (game.pilot.done ? 'Aligned' : 'Aligning') : slow ? 'Slow' : n; text('note', mode); $('note').hidden = !mode; $('climb').hidden = !c || game.up > 0 || game.hab > 3 || game.over || !(game.match ? ph.name === 'End game' : HALF_L - Math.abs(P.x) / IN < 140 && P.x * k < 0); text('net', net ? net.away ? 'No connection' : `${net.ping.toFixed(0)} ms` : ''); $('net').hidden = !net;
  };
  let low = 0; // a slow computer gets a less sharp picture before it gets a slow sim
  setInterval(() => {
    text('signal', net ? net.away ? 'No connection' : `Ping ${net.ping.toFixed(0)} ms` : ''); $('signal').hidden = !net;
    low = !document.hidden && !page() && fps < 48 ? low + 1 : 0; if (low > 7) { low = 0; s.softer(); }
    $('pad').textContent = input.pad ? input.pad.name + (input.pad.standard ? '' : ' (unknown layout, the sticks may be mixed up)') + (input.pad.rumble ? '' : '. This browser cannot make it rumble.') : 'To use a gamepad, plug it in and press any button.';
    $('stats').textContent = `Free speed ${(sim.motor().free / FT).toFixed(1)} ft/s, used ${(sim.top / FT).toFixed(1)}\nTotal ${(sim.mass / 0.4536).toFixed(0)} lb, ${fps.toFixed(0)} frames/s${performance.now() - slowed < 3000 ? '\nComputer too slow: the sim runs slower than real time' : ''}`;
  }, 400);
  game.step(); field(); buildCards(); title(); $('wait').hidden = true; if (canPlay && /^#[A-Za-z]{4}$/.test(location.hash)) join(location.hash.slice(1).toUpperCase()); requestAnimationFrame(t => { before = t; frame(t); });
  window.sim = sim; window.simView = { game, s, view, set, reset, draw, choose, start, room, title, multi, map, get net() { return net; }, get mirror() { return mirror; }, others }; // for the tests
}
