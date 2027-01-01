// The picture: hall, carpet, tape, robots and light. The field and its game pieces come from look.js of the game.
import * as T from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fieldPieces, IN, HALF_L, HALF_W } from '#game/field.js';
import { makeRobot, extent } from './body.js';
import { arena } from './arena.js';
import { dress } from '#game/look.js';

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
  const around = arena(scene, BLUE, RED), look = dress(scene, { T, mesh64, lifted, MAT, paint, area, band, BLUE, RED, BLACK, WHITE }), made = new Map(); // look: the field and the game pieces, from the folder of the game

  const TAPE = { white: '#f4f6f6', black: '#141618', blue: BLUE, red: RED };
  for (const p of fieldPieces()) if (p.kind === 'tape') {
    const [x0, z0] = p.from, [x1, z1] = p.to, n = Math.hypot(x1 - x0, z1 - z0), m = new T.Mesh(new T.PlaneGeometry(n * IN, p.wide * IN), new T.MeshStandardMaterial({ color: TAPE[p.color === 'team' ? p.side : p.color], roughness: 0.95, polygonOffset: true, polygonOffsetFactor: p.color === 'black' ? -1 : -2, polygonOffsetUnits: p.color === 'black' ? -1 : -2 }));
    m.rotation.set(-Math.PI / 2, 0, -Math.atan2(z1 - z0, x1 - x0)); m.position.set((x0 + x1) / 2 * IN, p.color === 'black' ? 0.001 : 0.0016, (z0 + z1) / 2 * IN); m.receiveShadow = true; scene.add(m);
  }

  // --- robots: each is built once, one is on the field
  const built = {}; let bot = null, color = BLUE;
  const get = spec => built[spec.id] ??= makeRobot(spec, mesh64, look.cad);
  const use = spec => { if (bot) scene.remove(bot.group); bot = get(spec); bot.bumperMat.color.set(color); scene.add(bot.group); };
  /** The robot of another player, with the name above it. */
  const spare = {}, label = name => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); x.font = '700 60px "Avenir Next","Segoe UI",sans-serif'; const w = Math.min(500, x.measureText(name).width + 44); x.fillStyle = 'rgba(14,17,21,.72)'; x.beginPath(); x.roundRect(256 - w / 2, 4, w, 88, 26); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 256, 50, 480); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); s.scale.set(0.72, 0.135, 1); return s; };
  const extra = (spec, side, name, sim) => { const b = spare[spec.id]?.pop() ?? makeRobot(spec, mesh64, look.cad); b.bumperMat.color.set(side === 'blue' ? BLUE : RED); b.setWheels(sim.modules, sim.radius); b.tag = label(name); scene.add(b.group, b.tag); return b; };
  const drop = b => { scene.remove(b.group, b.tag); b.tag.material.map.dispose(); b.tag.material.dispose(); (spare[b.spec.id] ??= []).push(b); };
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
    const b = makeRobot(spec, mesh64, look.cad), v = new T.Vector3(); prepare(b); const { mesh: toy, kind } = look.sample(spec), hand = b.hand(kind); b.group.updateMatrixWorld(true); hand.getWorldPosition(toy.position); hand.getWorldQuaternion(toy.quaternion); b.group.add(toy); b.group.updateMatrixWorld(true); let r = 0, h = 0;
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
  /** The picture of a game piece. */
  const piece = b => { let m = made.get(b); if (!m) { made.set(b, m = look.make(b)); m.visible = false; scene.add(m); } return m; };
  return { gl, scene, camera, around, look, piece, seen: b => made.has(b), ring, sun, use, extra, drop, turntable, get robot() { return bot.group; }, hand: (kind, low) => bot.hand(kind, low), /** How high the arm is. */ reach: () => bot.reach(), setPose: (...j) => bot.set(...j), climb: v => bot.climb(v), setWheels: sim => bot.setWheels(sim.modules, sim.radius), placeWheels: sim => bot.placeWheels(sim.modules), team: c => { color = c === 'blue' ? BLUE : RED; bot?.bumperMat.color.set(color); }, softer: () => { if (sharp > 0.75) { sharp -= 0.25; size(); } else sun.castShadow = false; }, render: () => gl.render(scene, camera) };
}
