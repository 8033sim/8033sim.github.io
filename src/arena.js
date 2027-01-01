// Everything around the field: a dim sports hall, stands with people, driver stations, scoring table. Only for the look: nothing here is solid.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { IN, HALF_L, HALF_W, WALL } from '#game/field.js'; // WALL: where the driver stations are. With WALL.substation (2023) the human player and the spare pieces of an alliance are at the other end

const HALL = { x: 17.6, z: 12.6, y: 8.6 }, STATION = 1.829; // half length, half width, height of the walls (m); width of one player station
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

export function arena(scene, BLUE, RED) {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; // always the same arena
  const mat = (color, more) => new T.MeshStandardMaterial({ color, roughness: 0.85, ...more }), light = (color, more) => new T.MeshBasicMaterial({ color, toneMapped: false, ...more });
  const box = (w, h, d, x, y, z, m, parent = scene) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  const L = HALF_L * IN, W = HALF_W * IN, MID = WALL.mid * IN, AREA = WALL.area ? { mid: WALL.area.mid * IN, wide: WALL.area.wide * IN } : { mid: 0, wide: 9.14 }, dummy = new T.Object3D(), color = new T.Color(), unit = new T.BoxGeometry(1, 1, 1);
  const many = (geo, m, list, parent = scene) => { const i = new T.InstancedMesh(geo, m, list.length); list.forEach((o, n) => { dummy.position.set(...o.at); dummy.rotation.set(o.tip ?? 0, o.turn ?? 0, 0); dummy.scale.set(...(o.size ?? [1, 1, 1])); dummy.updateMatrix(); i.setMatrixAt(n, dummy.matrix); if (o.color) i.setColorAt(n, color.set(o.color)); }); i.frustumCulled = false; parent.add(i); return i; };

  // --- hall: metal siding, columns, and a dark roof on trusses. Every wall is only visible from inside, so the camera from the top looks through the roof
  const siding = canvas(64, 256, x => { x.fillStyle = '#7d8288'; x.fillRect(0, 0, 64, 256); for (let i = 0; i < 4; i++) { x.fillStyle = '#8b9096'; x.fillRect(0, i * 64 + 6, 64, 20); x.fillStyle = '#3d4147'; x.fillRect(0, i * 64, 64, 4); } });
  for (const [w, x, z, turn] of [[HALL.x * 2, 0, -HALL.z, 0], [HALL.x * 2, 0, HALL.z, Math.PI], [HALL.z * 2, -HALL.x, 0, Math.PI / 2], [HALL.z * 2, HALL.x, 0, -Math.PI / 2]]) {
    const t = siding.clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(w / 2, 2.4); const m = new T.Mesh(new T.PlaneGeometry(w, HALL.y), mat('#c3c8d4', { map: t, emissive: '#23262e' })); m.position.set(x, HALL.y / 2 - 0.1, z); m.rotation.y = turn; scene.add(m);
    const foot = new T.Mesh(new T.PlaneGeometry(w, 1.1), mat('#2d3138')); foot.position.set(x, 0.45, z); foot.translateX(0); foot.rotation.y = turn; foot.translateZ(0.01); scene.add(foot);
  }
  const roof = new T.Group(); scene.add(roof);
  const deck = new T.Mesh(new T.PlaneGeometry(HALL.x * 2, HALL.z * 2), mat('#2c3038')); deck.rotation.x = Math.PI / 2; deck.position.y = HALL.y - 0.1; roof.add(deck);
  const steel = mat('#8b909a', { roughness: 0.6, metalness: 0.2 }), dim = mat('#4a4e57'), beams = [], thin = [], lamps = [];
  for (let x = -14.6; x <= 14.7; x += 5.84) {
    beams.push({ at: [x, HALL.y - 0.35, 0], size: [0.18, 0.2, HALL.z * 2] }, { at: [x, HALL.y - 1.25, 0], size: [0.16, 0.16, HALL.z * 2] });
    for (const s of [-1, 1]) beams.push({ at: [x, HALL.y / 2, s * (HALL.z - 0.12)], size: [0.3, HALL.y, 0.22] });
    for (let i = 0; i < 16; i++) { const z = -HALL.z + (i + 0.5) * HALL.z / 8; thin.push({ at: [x, HALL.y - 0.8, z], size: [0.07, 0.07, 1.8], tip: (i % 2 ? 1 : -1) * 0.52 }); }
    for (const z of [-5.2, 0, 5.2]) lamps.push({ at: [x + 2.92, HALL.y - 1.05, z], size: [0.95, 0.07, 0.42] });
  }
  for (let z = -HALL.z + 1.6; z < HALL.z; z += 1.6) thin.push({ at: [0, HALL.y - 0.2, z], size: [HALL.x * 2, 0.09, 0.07] });
  many(unit, steel, beams, roof); many(unit, dim, thin, roof); many(unit, light('#eef3ff'), lamps.slice(0, -3), roof);
  for (const z of [-7.6, 7.6]) { const g = new T.Mesh(new T.PlaneGeometry(HALL.x * 1.7, 0.9), light('#33466b')); g.rotation.x = Math.PI / 2; g.position.set(0, HALL.y - 0.13, z); roof.add(g); }

  // --- floor of the hall, and the edge of the carpet
  const land = new T.Mesh(new T.PlaneGeometry(HALL.x * 2, HALL.z * 2), mat('#34373e', { roughness: 0.7 })); land.rotation.x = -Math.PI / 2; land.position.y = -0.03; scene.add(land);
  for (const s of [-1, 1]) box(L * 2 + 6.1, 0.012, 0.06, 0, 0, s * (W + 1.2), mat('#c9a21f'));

  // --- stands on both long sides, with wooden aisles and hand rails
  const steps = [], seats = [], people = [], hair = [], rails = [], shirts = ['#2b57b8', '#a8322f', '#b98a22', '#27785d', '#57409a', '#b5602a', '#2b363c', '#b9bfc3', '#1a7488', '#93406a'], skin = ['#e2bb9a', '#c8946e', '#9a694a', '#704a32', '#4d3326'];
  for (const s of [-1, 1]) for (let row = 0; row < 6; row++) {
    const y = 0.35 + row * 0.42, z = s * (W + 2.6 + row * 0.8);
    for (let part = -1; part <= 1; part++) {
      const cx = part * 6; steps.push({ at: [cx, y / 2, z], size: [5.1, y, 0.8], color: '#8a8580' }); seats.push({ at: [cx, y + 0.2, z + s * 0.12], size: [5, 0.07, 0.36] }, { at: [cx, y + 0.1, z - s * 0.02], size: [5, 0.16, 0.05] });
      for (let i = 0; i < 9; i++) if (rnd() < 0.72) { const px = cx - 2.25 + i * 0.56 + (rnd() - 0.5) * 0.12, h = 0.92 + rnd() * 0.16; people.push({ at: [px, y + 0.52 * h, z + s * 0.08], size: [h, h, h], turn: rnd() * 6, color: shirts[Math.floor(rnd() * shirts.length)] }); hair.push({ at: [px, y + 0.97 * h, z + s * 0.05], size: [h, h, h], color: skin[Math.floor(rnd() * skin.length)] }); }
    }
    for (const a of [-9, -3, 3, 9]) { steps.push({ at: [a, y / 2, z], size: [0.9, y, 0.8], color: '#8f7350' }, { at: [a, y + 0.1, z + s * 0.2], size: [0.9, 0.2, 0.4], color: '#a08358' }); for (const o of [0.28, -0.28]) rails.push({ at: [a, y + 0.5, z + o], size: [0.035, 1, 0.035] }); rails.push({ at: [a, y + 1, z], size: [0.035, 0.035, 0.6] }); }
  }
  many(unit, mat('#ffffff'), steps); many(unit, mat('#1d3fb0'), seats); many(unit, mat('#121417'), rails);
  many(new T.CapsuleGeometry(0.17, 0.32, 3, 8), mat('#ffffff'), people); many(new T.SphereGeometry(0.115, 10, 8), mat('#ffffff'), hair);
  for (const s of [-1, 1]) for (let part = -1; part <= 1; part++) { box(5.1, 0.5, 0.04, part * 6, 0.42, s * (W + 2.16), mat(part ? (part < 0 ? BLUE : RED) : '#20252b')); box(5.1, 0.05, 0.05, part * 6, 3.35, s * (W + 7.05), mat('#5a6068')); }

  // --- people of the drive team: they stand, and hold something in front of them
  const limb = (a, b, r) => { const p = new T.Vector3(...a), q = new T.Vector3(...b), n = p.distanceTo(q), g = new T.CapsuleGeometry(r, n, 3, 8); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(p).normalize())); g.translate(...p.add(q).multiplyScalar(0.5).toArray()); return g; };
  const ball3 = (r, at, size = [1, 1, 1]) => { const g = new T.SphereGeometry(r, 16, 12); g.scale(...size); g.translate(...at); return g; };
  const SHAPE = {
    trousers: mergeGeometries([limb([0, 0.1, 0.095], [0, 0.82, 0.085], 0.078), limb([0, 0.1, -0.095], [0, 0.82, -0.085], 0.078)]), shoes: mergeGeometries([0.1, -0.1].map(z => ball3(0.07, [0.045, 0.045, z], [1.7, 0.65, 0.9]))),
    shirt: mergeGeometries([(() => { const g = new T.CapsuleGeometry(0.165, 0.3, 4, 14); g.scale(0.72, 1, 1.12); g.translate(0, 1.13, 0); return g; })(), ...[1, -1].map(s => limb([0, 1.34, s * 0.2], [0.05, 1.13, s * 0.25], 0.055))]),
    skin: mergeGeometries([ball3(0.1, [0.01, 1.6, 0], [0.98, 1.2, 0.86]), limb([0, 1.4, 0], [0, 1.5, 0], 0.045), ...[1, -1].map(s => limb([0.05, 1.12, s * 0.25], [0.32, 1.07, s * 0.1], 0.036))]),
    hair: ball3(0.108, [-0.014, 1.63, 0], [0.98, 1.02, 0.92]), glasses: (() => { const g = new T.BoxGeometry(0.03, 0.035, 0.15); g.translate(0.095, 1.61, 0); return g; })(),
  };
  const cloth = { trousers: mat('#272b35'), shoes: mat('#111316'), glasses: mat('#dfe9ee', { roughness: 0.15, transparent: true, opacity: 0.45 }) };
  const person = (parent, x, z, turn, shirt, n) => { const p = new T.Group(), m = { ...cloth, shirt: mat(shirt), skin: mat(skin[n % 5]), hair: mat(['#2a1d16', '#4a3222', '#16130f', '#7a5a35'][n % 4]) }; for (const k in SHAPE) p.add(new T.Mesh(SHAPE[k], m[k])); p.position.set(x, 0, z); p.rotation.y = turn; const h = 0.96 + (n * 7 % 5) * 0.02; p.scale.set(h, h, h); parent.add(p); return p; };

  // --- alliance walls (manual 4.8.1): diamond plate below, window above, shelf behind, and on top the housing of the sandstorm shutter, the team light and the team sign
  const plate = canvas(128, 128, x => { x.fillStyle = '#9aa1a8'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.save(); x.translate(i * 32 + 16, j * 32 + 16); x.rotate(((i + j) % 2 ? 1 : -1) * Math.PI / 4); x.fillStyle = '#6f767e'; x.beginPath(); x.ellipse(1, 2, 13, 4, 0, 0, 7); x.fill(); x.fillStyle = '#cfd5da'; x.beginPath(); x.ellipse(0, 0, 12, 3.4, 0, 0, 7); x.fill(); x.restore(); } });
  plate.wrapS = plate.wrapT = T.RepeatWrapping; plate.repeat.set(9, 4.5); const tread = new T.MeshStandardMaterial({ map: plate, roughness: 0.42, metalness: 0.45 });
  const black = mat('#15181b', { roughness: 0.6 }), alu = mat('#b9c0c6', { metalness: 0.5, roughness: 0.4 }), off = mat('#2a2f35'), screen = light('#9fc3f5');
  /** A sign of small lamps. */
  const lampSign = (w, h) => { const c = document.createElement('canvas'); c.width = 384; c.height = Math.round(384 * h / w); const t = new T.CanvasTexture(c), x = c.getContext('2d'); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; let was = null;
    const show = (text, col) => { if (was === text + col) return; was = text + col; x.fillStyle = '#07080a'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = col; x.font = `800 ${c.height * 0.92}px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, c.height * 0.56); x.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < c.width; i += 8) x.fillRect(i, 0, 1.4, c.height); for (let i = 0; i < c.height; i += 8) x.fillRect(0, i, c.width, 1.4); t.needsUpdate = true; };
    show('', '#000'); return { show, mat: new T.MeshBasicMaterial({ map: t, toneMapped: false }) }; };
  /** 2023: the human player of an alliance stands at the other end, behind its double substation, with cones and cubes beside him. */
  const supply = (side, k, col) => {
    const [a, b] = WALL.substation.map(v => v * IN), mid = (a + b) / 2, end = -k, crew = new T.Group(), edge = (w, d, x, z) => box(w, 0.012, d, end * x, 0, z, mat(col)); scene.add(crew);
    person(crew, end * (L + 0.8), mid, end > 0 ? Math.PI : 0, col, 2); person(crew, end * (L - 2.3), -W - 0.95, -Math.PI / 2, col, 4); stations.push({ side, n: 0, team: crew });
    edge(0.05, 3.65, L + 3.0, mid - 0.62); edge(5.66, 0.05, L + 0.17, -W - 1.15); edge(0.05, 0.4, L - 2.66, -W - 0.97); // the tape around the substation area
    const cube = new T.BoxGeometry(0.235, 0.235, 0.235), cone = mergeGeometries([new T.BoxGeometry(0.212, 0.02, 0.212), new T.CylinderGeometry(0.024, 0.084, 0.3, 20).translate(0, 0.16, 0)]), violet = mat('#6d35b5'), gold = mat('#f2c318', { roughness: 0.6 });
    for (let i = 0; i < 24; i++) { const c = i % 2, m = new T.Mesh(c ? cube : cone, c ? violet : gold); m.position.set(end * (L + 1.75 + (i >> 3) * 0.34), c ? 0.12 : 0.01, mid - 1.75 + (i % 8) * 0.34); scene.add(m); racks[side].push(m); }
  };
  const stations = [], racks = {}, clocks = [], ball = new T.SphereGeometry(6.5 * IN, 20, 14), orange = mat('#d96a1c', { roughness: 0.7 }), disc = new T.CylinderGeometry(9.5 * IN, 9.5 * IN, 0.01, 28), yellow = mat('#c9a21f');
  for (const [side, k, col] of [['blue', -1, BLUE], ['red', 1, RED]]) {
    racks[side] = []; const lamp = side === 'blue' ? '#4d8dff' : '#ff4a44', out = k * Math.PI / 2, face = (w, h, m, x, y, z, back) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), m); p.position.set(k * (L + x), y, z); p.rotation.y = back ? out : -out; scene.add(p); return p; };
    const zone = new T.Mesh(new T.PlaneGeometry(3.05, AREA.wide), mat('#3a3e46', { roughness: 1 })); zone.rotation.x = -Math.PI / 2; zone.position.set(k * (L + 1.62), -0.004, AREA.mid); scene.add(zone);
    box(0.05, 0.012, AREA.wide, k * (L + 3.14), 0, AREA.mid, mat(col)); for (const s of [-1, 1]) box(3.05, 0.012, 0.05, k * (L + 1.62), 0, AREA.mid + s * AREA.wide / 2, mat(col));
    for (const s of [-1.5, -0.5, 0.5, 1.5]) box(0.05, 0.3, 0.05, k * (L + 0.03), 2.1, MID + s * STATION, alu);
    for (const n of [1, 2, 3]) {
      const z = MID - k * (2 - n) * STATION, sign = lampSign(0.74, 0.2), glow = off.clone(), team = new T.Group(); scene.add(team);
      face(STATION - 0.05, 0.9, tread, -0.006, 0.46, z); face(STATION - 0.05, 0.9, tread, 0.09, 0.46, z, true);
      box(0.12, 0.12, STATION - 0.1, k * (L + 0.03), 2.07, z, black); box(0.12, 0.015, STATION - 0.1, k * (L + 0.03), 2.0, z, alu); // shutter
      for (const o of [-0.28, 0.28]) box(0.03, 0.14, 0.03, k * (L + 0.03), 2.18, z + o, alu); box(0.07, 0.045, 0.74, k * (L + 0.03), 2.245, z, glow); box(0.07, 0.24, 0.78, k * (L + 0.03), 2.39, z, black);
      face(0.74, 0.2, sign.mat, -0.008, 2.39, z); face(0.74, 0.2, sign.mat, 0.068, 2.39, z, true);
      box(0.311, 0.02, 1.753, k * (L + 0.24), 0.93, z, alu); box(0.05, 0.004, 1.37, k * (L + 0.24), 0.943, z, black); // shelf with hook-and-loop tape
      const stop = z - k * 0.76; box(0.09, 0.06, 0.09, k * (L + 0.24), 0.97, stop, yellow); const knob = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.03, 16), mat('#d42c2c')); knob.position.set(k * (L + 0.24), 1.015, stop); scene.add(knob);
      if (n === 2) { box(0.18, 0.4, 0.9, k * (L + 0.18), 0.5, z, off); const c = lampSign(0.42, 0.15); clocks.push({ ...c, side, parts: [box(0.05, 0.19, 0.46, k * (L + 0.07), 1.86, z, black), face(0.42, 0.15, c.mat, 0.098, 1.865, z, true), face(0.44, 0.015, mat('#f4f6f6'), 0.099, 1.777, z, true)] }); }
      // the drive team, only where a robot drives: driver, operator, coach, and a laptop on the shelf
      box(0.24, 0.018, 0.34, k * (L + 0.27), 0.952, z, black, team); const lid = box(0.012, 0.22, 0.34, k * (L + 0.13), 1.06, z, black, team), view = new T.Mesh(new T.PlaneGeometry(0.31, 0.19), screen); lid.rotation.z = k * 0.25; view.position.set(k * 0.0075, 0, 0); view.rotation.y = out; lid.add(view);
      const look = k > 0 ? Math.PI : 0; for (const [o, dx, i] of [[-0.42, 0.72, 0], [0.42, 0.72, 1], [0.02, 1.25, 2]]) { person(team, k * (L + dx), z + o, look, col, n + i * 2 + (k > 0)); if (i < 2) box(0.07, 0.035, 0.15, k * (L + dx - 0.35), 1.08, z + o, black, team); }
      stations.push({ side, n, sign, glow, team, lamp });
    }
    if (WALL.substation) { supply(side, k, col); continue; }
    const helpers = new T.Group(); scene.add(helpers); for (const s of [-1, 1]) person(helpers, k * (L + 0.85), s * 3.15, (k > 0 ? Math.PI : 0) + s * k * 0.35, col, 3 + s); stations.push({ side, n: 0, team: helpers });
    for (const s of [-1, 1]) {
      box(0.36, 0.05, 2.03, k * (L + 2.7), 0.03, s * 3.3, mat('#c9ced2')); for (let i = 0; i < 6; i++) { const b = new T.Mesh(ball, orange); b.position.set(k * (L + 2.7), 0.21, s * (2.46 + i * 0.336)); scene.add(b); racks[side].push(b); }
      box(0.56, 0.12, 0.48, k * (L + 2.0), 0.05, s * 4.15, mat('#c9ced2')); for (let i = 0; i < 9; i++) { const d = new T.Mesh(disc, i % 2 ? yellow : mat('#dfe3e5')); d.rotation.z = Math.PI / 2; d.position.set(k * (L + 1.78 + i * 0.055), 0.32, s * 4.15); scene.add(d); }
    }
  }
  // --- scoring table with the field staff, beside the cable protector
  box(4.2, 0.04, 0.75, 0, 0.75, W + 0.78, mat('#3a4148')); box(4.2, 0.72, 0.03, 0, 0.37, W + 0.42, black);
  for (const [i, p] of [-1.5, -0.5, 0.5, 1.5].entries()) { box(0.5, 0.31, 0.025, p, 0.98, W + 0.72, black); const v = new T.Mesh(new T.PlaneGeometry(0.46, 0.27), screen); v.position.set(p, 0.98, W + 0.735); scene.add(v); box(0.05, 0.1, 0.05, p, 0.81, W + 0.74, black); person(scene, p, W + 1.22, Math.PI / 2, i === 1 ? '#c9a21f' : '#2f353c', i + 1); }
  const names = { blue: '#76a9ff', red: '#ff6a60' };
  return {
    roof, stock: left => { for (const k of ['blue', 'red']) racks[k].forEach((b, i) => { b.visible = i < left[k]; }); },
    /** seats: who drives where. The time on the clocks, and if the robots are on. inside: the camera stands at this station, so the drive team is in the way. */
    show: ({ side, station, seats, time, on, inside }) => {
      for (const s of stations) { const seat = seats.find(p => p.side === s.side && (p.station === s.n || !s.n)), mine = !!seat; s.team.visible = mine && !(inside && s.side === side && s.n === station); if (!s.n) continue; s.sign.show(seat?.team ?? '', names[s.side]); s.glow.color.set(mine && on ? s.lamp : '#2a2f35'); s.glow.emissive.set(mine && on ? s.lamp : '#000000'); }
      for (const c of clocks) { c.show(time, '#ffb52e'); for (const p of c.parts) p.visible = !(inside && c.side === side && station === 2); } // from this close it would hide the field, and the time is on the screen anyway
    },
  };
}
