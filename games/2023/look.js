// How the 2023 field and its game pieces look: the CAD in flat colors, tags, wire panels, charge stations, shelves, cones and cubes. Only for the browser.
import data from './data/field.json';
import { IN, HALF_L, HALF_W, STATIONS, SHELVES, MARKS, NODES } from './field.js';

export function dress(scene, { T, mesh64, lifted, MAT, paint, area, band, BLUE, RED, BLACK, WHITE }) {
  const COLOR = { blue: BLUE, red: RED }, LOOK = { ...MAT, dark: { color: '#30353b', metalness: 0.2, roughness: 0.6 }, glass: { ...MAT.glass, opacity: 0.24 }, top: { color: '#e9eef1', transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.25 }, ramp: { color: '#c9d0d4', roughness: 0.45 } };
  const clear = name => !!LOOK[name]?.transparent, std = more => new T.MeshStandardMaterial({ roughness: 0.7, side: T.DoubleSide, ...more }), G = Object.fromEntries(Object.entries(data.groups).map(([k, v]) => [k, (/^(deck|ramp|toy|shelf)/.test(k) ? g => g : lifted)(mesh64(v))]));
  const mesh = (g, m, see = false) => { const o = new T.Mesh(g, m); o.castShadow = !see; o.receiveShadow = !see; if (see) o.renderOrder = 2; return o; };
  const put = (o, x, y, z, parent = scene) => { o.position.set(x * IN, y * IN, z * IN); parent.add(o); return o; }, box = (w, h, d, m) => mesh(new T.BoxGeometry(w * IN, h * IN, d * IN), m);
  const ends = [['blue', -1], ['red', 1]]; // the CAD is packed for x < 0. The other end is its mirror image

  // --- what stands still
  for (const [key, g] of Object.entries(G)) {
    if (/^(deck|ramp|toy|shelf)/.test(key)) continue; const name = key.replace('load:', ''), m = name === 'team' ? null : std(LOOK[name]);
    for (const [side, k] of ends) { const o = mesh(g, m ?? std({ color: COLOR[side], roughness: 0.6 }), clear(name)); o.scale.x = -k; scene.add(o); }
  }
  for (const z of [-1, 1]) put(box(HALF_L * 2, 2.5, 0.9, std(MAT.frame)), 0, 0.7, z * (HALF_W + 0.6)); // closes the lower edge of the guardrails
  for (const m of MARKS) { const o = new T.Mesh(new T.PlaneGeometry(0.9 * IN, 0.9 * IN), std({ color: WHITE, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); o.rotation.x = -Math.PI / 2; put(o, m.at[0], 0.08, m.at[2]); }
  for (const [, k] of ends) put(box(78, 0.35, 0.62, std({ color: WHITE, roughness: 0.9 })), k * 232.36, 12.35, -58.48); // white tape on the barrier

  // --- tags: own patterns, only the numbers are those of the field
  const tag = id => paint(x => { const u = 256 / 8; x.fillStyle = WHITE; x.fillRect(0, 0, 256, 256); x.fillStyle = BLACK; x.fillRect(u, u, 6 * u, 6 * u); x.fillStyle = WHITE; let bits = (id * 40503 + 12289) % 65536; for (let i = 0; i < 16; i++, bits >>= 1) if (bits & 1) x.fillRect((2 + i % 4) * u, (2 + (i >> 2)) * u, u + 0.5, u + 0.5); x.fillStyle = BLACK; x.font = '700 22px Arial'; x.textAlign = 'center'; x.fillText('ID ' + id, 128, 251); });
  const sign = (id, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(10.2 * IN, 10.2 * IN), std({ map: tag(id), side: T.FrontSide })); m.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; put(m, x, y, z); };
  const cols = [7, 4, 1].map(c => NODES[c].at[2]); cols.forEach((z, i) => { sign(1 + i, 285.05, 18.27, z); sign(8 - i, -285.05, 18.27, z); }); sign(4, 311.15, 27.35, -107.93); sign(5, -311.15, 27.35, -107.93);

  // --- wire panels of the single substations
  const wire = paint(x => { x.clearRect(0, 0, 256, 256); x.fillStyle = '#1d2023'; x.fillRect(0, 0, 256, 22); x.fillRect(0, 0, 22, 256); }); wire.wrapS = wire.wrapT = T.RepeatWrapping;
  const panel = (w, h) => { const g = new T.PlaneGeometry(w * IN, h * IN), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * w / 3, u.getY(i) * h / 3); const m = mesh(g, std({ map: wire, transparent: true, depthWrite: false }), true); m.renderOrder = 1; return m; };
  for (const [, k] of ends) { put(panel(78, 58), k * 286, 51, -161.4); put(panel(25.5, 80), k * 221.6, 41, -174.4).rotation.y = Math.PI / 2; }

  // --- charge stations. Each moving part has its zero point where Balance.parts() puts it: the middle of the top, and the hinge of each ramp
  const lights = {}, stations = {}, decal = side => paint(x => { const c = COLOR[side], rhomb = (col, r) => area(x, col, [[0.5 - r, 0.5], [0.5, 0.5 + r], [0.5 + r, 0.5], [0.5, 0.5 - r]]); band(x, c, 0, 1); rhomb(BLACK, 0.44); rhomb(WHITE, 0.4); rhomb(c, 0.2); });
  for (const s of STATIONS) {
    const flip = s.side === 'blue' ? 1 : -1, part = {}, group = name => { const g = part[name] = new T.Group(); scene.add(g); return g; }, deck = group('deck'), lamp = lights[s.side] = std({ color: '#4a5056', roughness: 0.4 });
    for (const [key, m] of [['deck:frame', std(MAT.frame)], ['deck:top', std(LOOK.top)], ['deck:lamp', lamp]]) { const o = mesh(G[key], m, key === 'deck:top'); o.scale.x = flip; if (key === 'deck:top') o.castShadow = true; deck.add(o); }
    const art = new T.Mesh(new T.PlaneGeometry(48 * IN, 24 * IN), std({ map: decal(s.side), roughness: 0.55 })); art.rotation.set(-Math.PI / 2, 0, Math.PI / 2); put(art, 0, 0.09, 0, deck); art.receiveShadow = true;
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const a = box(7, 0.12, 0.7, lamp), b = box(0.7, 0.12, 7, lamp); a.castShadow = b.castShadow = false; put(a, x * 18.5, 0.1, z * 38, deck); put(b, x * 15, 0.1, z * 41.5, deck); } // the lights in the four corners
    for (const k of [-1, 1]) put(box(9, 0.2, 95.6, std(MAT.frame)), s.at[0] + k * (s.toe - 4.5), 0.1, s.at[2]); // the floor plates below the ends of the ramps
    for (const [name, k] of [['ramp-', -1], ['ramp+', 1]]) { const o = mesh(G.ramp, std(LOOK.ramp)); o.scale.x = k; group(name).add(o); }
    const home = { deck: [s.at[0], s.top, s.at[2]], 'ramp-': [s.at[0] - s.hinge[0], s.hinge[1], s.at[2]], 'ramp+': [s.at[0] + s.hinge[0], s.hinge[1], s.at[2]] }; for (const n in home) part[n].position.set(...home[n].map(v => v * IN));
    stations[s.side] = part;
  }

  // --- sliding shelves, drawn where they are out
  const shelves = SHELVES.map(s => { const o = mesh(G.shelf, std({ color: '#26292d', roughness: 0.8 })); o.scale.x = s.at[0] < 0 ? 1 : -1; put(o, ...s.at); return { o, s, out: 1 }; });

  // --- cones and cubes
  const gold = std({ color: '#f7c61a', roughness: 0.55 }), violet = std({ color: '#7438c0', roughness: 0.75 }), toy = kind => mesh(G['toy:' + kind], kind === 'cone' ? gold : violet);
  let before = 0;
  return {
    make: b => toy(b.kind === 'cube' ? 'cube' : 'cone'),
    each: () => {},
    sample: spec => { const kind = spec.only === 'cube' ? 'cube' : 'cone'; return { mesh: toy(kind), kind }; },
    /** Moves the charge stations and the shelves. field.balance: { blue, red } with parts() and level. field.shelves (can be missing): 0 = in the portal, 1 = out. */
    show(field, seconds = 0) {
      const dt = Math.min(0.1, Math.max(0, seconds - before)); before = seconds;
      for (const side in stations) {
        const b = field?.balance?.[side], on = b ? !!b.level : true; if (b?.parts) for (const { name, p, q } of b.parts()) { const o = stations[side][name]; if (o) { o.position.set(...p); o.quaternion.set(q.x, q.y, q.z, q.w); } }
        const m = lights[side]; if (m.userData.on !== on) { m.userData.on = on; m.color.set(on ? COLOR[side] : '#4a5056'); m.emissive.set(on ? COLOR[side] : '#000000'); m.emissiveIntensity = 1.6; }
      }
      shelves.forEach((e, i) => { const to = field?.shelves?.[i] ?? 1; e.out += (to - e.out) * Math.min(1, dt * 7); e.o.position.z = (e.s.in + (e.s.at[2] - e.s.in) * e.out) * IN; });
    },
  };
}
