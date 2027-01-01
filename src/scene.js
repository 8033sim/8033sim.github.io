// The picture: field and robot from the CAD, tape, wheels, light.
import * as T from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import fieldData from '#game/data/field.json';
import { fieldPieces, IN, HALF_L, HALF_W } from '#game/field.js';
import { makeRobot, extent } from './body.js';
import { arena } from './arena.js';
import { BALL, PANEL, CARGO, DISCS } from '#game/game.js';

const mesh64 = s => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)), v = new Int16Array(b.buffer), p = new Float32Array(v.length); for (let i = 0; i < v.length; i++) p[i] = v[i] / 2000; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); return toCreasedNormals(g, 0.6); };
/** Without the faces that lie flat on the carpet: nobody sees them, and they flicker through it. */
const lifted = g => { const p = g.attributes.position, out = []; for (let i = 0; i < p.count; i += 3) if (Math.max(p.getY(i), p.getY(i + 1), p.getY(i + 2)) > 0.001) for (let n = i; n < i + 3; n++) out.push(p.getX(n), p.getY(n), p.getZ(n)); const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(out, 3)); return toCreasedNormals(q, 0.6); };
const BLUE = '#1f55d0', RED = '#d42c2c', SKY = '#14161b', BLACK = '#17191b', WHITE = '#f1f3f3';
const plain = (color, more) => ({ color, ...more });
const MAT = {
  blue: plain(BLUE), red: plain(RED), white: plain(WHITE), light: plain('#d3d8db'), black: plain('#222528'), plate: plain('#a3abb0', { metalness: 0.55, roughness: 0.42 }), frame: plain('#b4bcc1', { metalness: 0.35, roughness: 0.5 }),
  glass: plain('#b9d4de', { transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.08 }), frost: plain('#dfe8ec', { transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.4 }),
};
/** A picture for a painted face. draw gets a 256 x 256 canvas; v = 0 is the bottom. */
const paint = draw => { const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const area = (x, color, pts) => { x.fillStyle = color; x.beginPath(); pts.forEach(([u, v]) => x.lineTo(u * 256, (1 - v) * 256)); x.fill(); };
const band = (x, color, v0, v1) => area(x, color, [[0, v0], [1, v0], [1, v1], [0, v1]]);
// where on the picture a point of the field is (inches), and the picture. Stripes and windows follow the pictures of the manual, without logos
const PAINT = {
  Nose: { uv: (x, y) => [0.5, (y - 93) / 32], draw: (c, team) => { band(c, team, 0, 1); band(c, BLACK, 0, 0.04); band(c, WHITE, 0.6, 0.625); band(c, BLACK, 0.625, 1); } },
  Wing: { uv: (x, y) => [(Math.abs(Math.abs(x) - 96) - 17.4) / 28.6, y / 65], draw: (c, team) => {
    const edge = v => Math.max(0, 1 - v) ** 1.8, curve = (a, b) => { const p = []; for (let i = 0; i <= 32; i++) p.push([edge(i / 32) * a + b, i / 32]); return [[0, 0], ...p, [0, 1]]; };
    band(c, BLACK, 0, 1); area(c, team, curve(0.9, 0)); area(c, BLACK, curve(0.6, 0)); area(c, WHITE, curve(0.55, 0));
  } },
  Side: { uv: (x, y) => [(Math.abs(x) - 74.4) / 30.6, (y - 8) / 23.5], draw: (c, team) => { band(c, team, 0, 1); band(c, WHITE, 0.52, 0.8); area(c, WHITE, [[0, 0], [0.3, 0], [0.16, 0.34], [0, 0.42]]); area(c, BLACK, [[0.34, 0], [0.4, 0], [0.22, 0.4], [0.14, 0.42]]); } },
  Window: { uv: (x, y) => [(Math.abs(x) - 74.6) / 30.4, (y - 31.5) / 16.3], draw: (c, team) => { band(c, team, 0, 1); area(c, '#aeb6bb', [[0, 1], [0, 0.78], [0.42, 0.62], [0.72, 0], [1, 0], [1, 1]]); area(c, '#23292e', [[0.05, 0.95], [0.05, 0.84], [0.47, 0.68], [0.76, 0.06], [0.95, 0.06], [0.6, 0.95]]); } },
};
const PARTS = { Drivebase: '#c4cbcf', 'Turret and elevator': '#eceff0', Carriage: '#4b5459', Arm: BLUE, Intake: '#5b666c' };

function carpet() { // almost plain: a very fine grain, so that the eye can see the speed
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = 200 + Math.random() * 48 + ((i / 4) % 2) * 6; d.data.set([v, v, v, 255], i); }
  x.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(20, 10); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function makeScene(canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1;
  const scene = new T.Scene(); scene.background = new T.Color(SKY); 
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.3; pm.dispose();
  scene.add(new T.HemisphereLight('#dfe6ff', '#5b606e', 0.85));
  const sun = new T.DirectionalLight('#f6f4ff', 1.75); sun.position.set(-3, 12, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4; sun.shadow.intensity = 0.55;
  Object.assign(sun.shadow.camera, { left: -9.5, right: 9.5, top: 6, bottom: -6, near: 2, far: 24 }); scene.add(sun);

  const floor = new T.Mesh(new T.PlaneGeometry(HALF_L * 2 * IN + 6, HALF_W * 2 * IN + 2.4), new T.MeshStandardMaterial({ map: carpet(), color: '#43474c', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const around = arena(scene, BLUE, RED);

  const net = paint(x => { x.clearRect(0, 0, 256, 256); x.fillStyle = '#1b1e20'; x.fillRect(0, 0, 256, 30); x.fillRect(0, 0, 30, 256); }); net.wrapS = net.wrapT = T.RepeatWrapping;
  for (const [name, data] of Object.entries(fieldData.groups)) {
    const g = lifted(mesh64(data)), clear = name === 'glass' || name === 'frost', team = /^blue/.test(name) ? BLUE : RED, art = PAINT[name.replace(/^(blue|red)/, '')], p = g.attributes.position;
    let mat = MAT[name];
    if (art || name === 'net') {
      const uv = new Float32Array(p.count * 2), at = art?.uv ?? ((x, y, z) => [(Math.abs(Math.abs(x) - 88) < 0.5 ? z : x) / 4.4, y / 4.4]);
      for (let i = 0; i < p.count; i++) uv.set(at(p.getX(i) / IN, p.getY(i) / IN, p.getZ(i) / IN), i * 2);
      g.setAttribute('uv', new T.BufferAttribute(uv, 2)); mat = art ? { map: paint(x => art.draw(x, team)) } : { map: net, transparent: true, depthWrite: false };
    }
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ roughness: 0.7, side: T.DoubleSide, ...mat })); m.castShadow = !clear && name !== 'net'; m.receiveShadow = !clear; if (clear) m.renderOrder = 2; else if (name === 'net') m.renderOrder = 1; scene.add(m);
  }
  // the lowest tube of the guardrails is open in the CAD: a plate closes it and goes through the carpet, so the edge is clean
  for (const z of [-1, 1]) { const m = new T.Mesh(new T.BoxGeometry(HALF_L * 2 * IN, 4.1 * IN, 0.9 * IN), new T.MeshStandardMaterial(MAT.frame)); m.position.set(0, 1.05 * IN, z * (HALF_W + 0.25) * IN); m.receiveShadow = true; scene.add(m); }
  // white vision targets: two strips of 5 1/2 x 2, 14.5 degrees, 8 apart at the closest points (manual 4.10). And 3 in of black tape beside the windows
  const strip = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, side: T.DoubleSide }), sticker = new T.PlaneGeometry(2 * IN, 5.5 * IN), black = new T.MeshStandardMaterial({ color: '#1b1e20', roughness: 0.9, side: T.DoubleSide }), tapeUp = new T.PlaneGeometry(3 * IN, 40 * IN);
  const mark = (x, top, z, nx, nz) => { for (const k of [1, -1]) { const h = new T.Group(); h.position.set(k * (x + nx * 0.25) * IN, (top - 2.91) * IN, k * (z + nz * 0.25) * IN); h.rotation.y = Math.atan2(k * nx, k * nz); for (const s of [-1, 1]) { const m = new T.Mesh(sticker, strip); m.position.x = s * 5.66 * IN; m.rotation.z = s * 14.5 * Math.PI / 180; h.add(m); } scene.add(h); } };
  for (const s of [-1, 1]) {
    mark(-96, 39.1, s * 131, 0, -s); for (const t of [-1, 1]) mark(-96 + t * 14.75, 31.5, s * 140.3, t * 0.877, -s * 0.481);
    for (const x of [-64.4, -42.6, -20.9]) mark(x, 31.4, s * 27.9, 0, s); mark(-104.9, 31.4, s * 11.15, -1, 0); mark(-324.2, 31.5, s * 135.1, 1, 0);
    for (const b of [-108, -36, 36]) for (const z of [b + 3.5, b + 68.5]) { const m = new T.Mesh(tapeUp, black); m.position.set(s * (HALF_L - 0.2) * IN, 57 * IN, z * IN); m.rotation.y = Math.PI / 2; scene.add(m); }
  }
  const TAPE = { white: '#f4f6f6', black: '#141618', blue: BLUE, red: RED };
  for (const p of fieldPieces()) if (p.kind === 'tape') {
    const [x0, z0] = p.from, [x1, z1] = p.to, n = Math.hypot(x1 - x0, z1 - z0), m = new T.Mesh(new T.PlaneGeometry(n * IN, p.wide * IN), new T.MeshStandardMaterial({ color: TAPE[p.color === 'team' ? p.side : p.color], roughness: 0.95, polygonOffset: true, polygonOffsetFactor: p.color === 'black' ? -1 : -2, polygonOffsetUnits: p.color === 'black' ? -1 : -2 }));
    m.rotation.set(-Math.PI / 2, 0, -Math.atan2(z1 - z0, x1 - x0)); m.position.set((x0 + x1) / 2 * IN, p.color === 'black' ? 0.001 : 0.0016, (z0 + z1) / 2 * IN); m.receiveShadow = true; scene.add(m);
  }

  // --- robots: each is built once, one is on the field
  const built = {}; let bot = null, color = BLUE;
  const get = spec => built[spec.id] ??= makeRobot(spec, mesh64, PARTS);
  const use = spec => { if (bot) scene.remove(bot.group); bot = get(spec); bot.bumperMat.color.set(color); scene.add(bot.group); };
  /** The robot of another player, with the name above it. */
  const spare = {}, label = name => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); x.font = '700 60px "Avenir Next","Segoe UI",sans-serif'; const w = Math.min(500, x.measureText(name).width + 44); x.fillStyle = 'rgba(14,17,21,.72)'; x.beginPath(); x.roundRect(256 - w / 2, 4, w, 88, 26); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 256, 50, 480); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); s.scale.set(0.72, 0.135, 1); return s; };
  const extra = (spec, side, name, sim) => { const b = spare[spec.id]?.pop() ?? makeRobot(spec, mesh64, PARTS); b.bumperMat.color.set(side === 'blue' ? BLUE : RED); b.setWheels(sim.modules, sim.radius); b.tag = label(name); scene.add(b.group, b.tag); return b; };
  const drop = b => { scene.remove(b.group, b.tag); b.tag.material.map.dispose(); b.tag.material.dispose(); (spare[b.spec.id] ??= []).push(b); };
  // --- cargo
  const round = new T.SphereGeometry(BALL.r, 32, 20), orange = new T.MeshStandardMaterial({ color: '#f47a20', roughness: 0.7 }), seam = new T.MeshStandardMaterial({ color: '#c95c10', roughness: 0.8 }), line = new T.TorusGeometry(BALL.r * 0.992, 0.0035, 6, 48);
  const cargo = Array.from({ length: CARGO }, () => { const m = new T.Mesh(round, orange); m.castShadow = m.receiveShadow = true; m.add(new T.Mesh(line, seam)); const b = new T.Mesh(line, seam); b.rotation.y = Math.PI / 2; m.add(b); m.visible = false; scene.add(m); return m; });
  // --- hatch panels: white edge, yellow and dark fields. The axis of the disc is up, as in the physics
  const disc = isNull => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), ringOf = (r, color) => { x.fillStyle = color; x.beginPath(); x.arc(128, 128, r / PANEL.r * 128, 0, 7); x.fill(); };
    ringOf(PANEL.r, '#f6f7f7'); ringOf(8.4, '#f2c318'); x.fillStyle = '#33383b'; for (const a of [0, Math.PI]) { x.beginPath(); x.arc(128, 128, 8 / PANEL.r * 128, a + 0.45, a + Math.PI - 0.45); x.arc(128, 128, 4.2 / PANEL.r * 128, a + Math.PI - 0.6, a + 0.6, true); x.fill(); } ringOf(3.7, '#f6f7f7');
    if (isNull) { x.fillStyle = '#ffffff'; x.fillRect(0, 106, 256, 44); } // null panels carry white tape
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.MeshStandardMaterial({ map: t, roughness: 0.55, side: T.DoubleSide });
  };
  const shape = new T.Shape(); shape.absarc(0, 0, PANEL.r * IN, 0, Math.PI * 2); const hole = new T.Path(); hole.absarc(0, 0, PANEL.hole * IN, 0, Math.PI * 2, true); shape.holes.push(hole);
  const discGeo = new T.ExtrudeGeometry(shape, { depth: PANEL.thick * IN, bevelEnabled: false, curveSegments: 40 }); { const p = discGeo.attributes.position, u = discGeo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (2 * PANEL.r * IN) + 0.5, p.getY(i) / (2 * PANEL.r * IN) + 0.5); }
  discGeo.translate(0, 0, -PANEL.thick / 2 * IN); discGeo.rotateX(-Math.PI / 2);
  const discMat = [disc(false), disc(true)], panels = Array.from({ length: DISCS }, () => { const m = new T.Mesh(discGeo, discMat[0]); m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); return m; });
  // a soft ring marks the goal that the turret looks at
  const ring = new T.Mesh(new T.RingGeometry(0.235, 0.265, 48), new T.MeshBasicMaterial({ transparent: true, opacity: 0.9, side: T.DoubleSide, depthTest: false, toneMapped: false })); ring.renderOrder = 5; ring.visible = false; scene.add(ring);
  const camera = new T.PerspectiveCamera(58, 1, 0.12, 320);
  let sharp = 1.75;
  const size = () => { const w = innerWidth, h = innerHeight; gl.setPixelRatio(Math.min(devicePixelRatio, sharp)); gl.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  addEventListener('resize', size); size();
  /** The turning robots on the pages. Each one is drawn in a corner of the big canvas, which is hidden there, and copied to the small canvas of the page.
   *  list: { canvas, spec, back (color), all (robots that share one scale) }, prepare: puts a new model in its pose. */
  const models = {}, stage = new T.Scene(), lens = new T.PerspectiveCamera(25, 1, 0.1, 40), from = new T.Vector3(3.5, 1.15, 3.1).normalize(), hoop = new T.Mesh(new T.RingGeometry(0.985, 1, 96), new T.MeshBasicMaterial({ color: '#4d6b70', toneMapped: false, side: T.DoubleSide })), fits = {};
  { stage.environment = scene.environment; stage.environmentIntensity = 0.6; const l = new T.DirectionalLight('#fffaf2', 1.6); l.position.set(3, 6, 3); hoop.rotation.x = -Math.PI / 2; stage.add(new T.HemisphereLight('#ffffff', '#c3ccd1', 1.3), l, hoop); }
  const model = (spec, prepare) => models[spec.id] ??= (() => {
    const b = makeRobot(spec, mesh64, PARTS), v = new T.Vector3(); prepare(b); const panel = spec.only === 'panel', ball = panel ? new T.Mesh(discGeo, discMat[0]) : new T.Mesh(round, orange); b.group.updateMatrixWorld(true); (panel ? b.plate : b.grip).getWorldPosition(ball.position); if (panel) b.plate.getWorldQuaternion(ball.quaternion); b.group.add(ball); b.group.updateMatrixWorld(true); let r = 0, h = 0;
    b.group.traverse(m => { const p = m.geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); r = Math.max(r, Math.hypot(v.x, v.z)); h = Math.max(h, v.y); } }); return { b, r, h };
  })();
  /** How far away the camera stands so that the robot stays inside the picture all the way around. */
  const far = (r, h, aspect) => fits[[r, h, aspect.toFixed(2)]] ??= (() => { let a = 1, z = 20; const v = new T.Vector3(); lens.aspect = aspect; lens.updateProjectionMatrix(); for (let n = 0; n < 24; n++) { const d = (a + z) / 2; lens.position.copy(from).multiplyScalar(d).setY(from.y * d + h * 0.46); lens.lookAt(0, h * 0.46, 0); lens.updateMatrixWorld(); let ok = true; for (let i = 0; i < 24; i++) for (const y of [0, h]) { v.set(r * Math.cos(i * Math.PI / 12), y, r * Math.sin(i * Math.PI / 12)).project(lens); if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) ok = false; } if (ok) z = d; else a = d; } return z; })();
  const turntable = (list, angle, prepare) => {
    const k = gl.getPixelRatio(), W = canvas.width, H = canvas.height, done = []; let x = 0, y = 0, row = 0, fresh = 2; // new models in one frame, so that a long list does not stop the page
    gl.setScissorTest(true);
    const copy = () => { for (const p of done.splice(0)) p.to.drawImage(canvas, p.x, H - p.y - p.h, p.w, p.h, 0, 0, p.w, p.h); x = y = row = 0; };
    for (const { canvas: c, spec, back, all = [spec] } of list) {
      const b = c.getBoundingClientRect(); if (!b.width || b.bottom < 0 || b.top > innerHeight) continue; if (!models[spec.id] && spec.rig && fresh-- <= 0) continue; const w = Math.min(W, Math.round(b.width * k)), h = Math.min(H, Math.round(b.height * k)); if (c.width !== w || c.height !== h) c.width = w, c.height = h;
      if (x + w > W) x = 0, y += row, row = 0; if (y + h > H) copy(); row = Math.max(row, h);
      const m = model(spec, prepare), group = all.map(s => { const e = extent(s); return e ? { r: e[0], h: e[1] } : model(s, prepare); }), r = Math.max(...group.map(g => g.r)), high = Math.max(...group.map(g => g.h)), d = far(r, high, w / h); lens.aspect = w / h; lens.updateProjectionMatrix(); lens.position.copy(from).multiplyScalar(d).setY(from.y * d + high * 0.46); lens.lookAt(0, high * 0.46, 0);
      m.b.bumperMat.color.set(color); m.b.group.rotation.y = angle; hoop.scale.setScalar(m.r); stage.add(m.b.group); gl.setClearColor(back, 1); gl.setViewport(x / k, y / k, w / k, h / k); gl.setScissor(x / k, y / k, w / k, h / k); gl.render(stage, lens); stage.remove(m.b.group);
      done.push({ to: c.getContext('2d'), x, y, w, h }); x += w;
    }
    copy(); gl.setScissorTest(false); gl.setViewport(0, 0, innerWidth, innerHeight);
  };
  return { gl, scene, camera, around, cargo, panels, discMat, ring, sun, use, extra, drop, turntable, get robot() { return bot.group; }, get grip() { return bot.grip; }, get plate() { return bot.plate; }, get low() { return bot.low; }, setPose: (...j) => bot.set(...j), climb: v => bot.climb(v), setWheels: sim => bot.setWheels(sim.modules, sim.radius), placeWheels: sim => bot.placeWheels(sim.modules), team: c => { color = c === 'blue' ? BLUE : RED; bot?.bumperMat.color.set(color); }, softer: () => { if (sharp > 0.75) { sharp -= 0.25; size(); } else sun.castShadow = false; }, render: () => gl.render(scene, camera) };
}
