// How the 2019 field and its game pieces look: the CAD, the painted faces, vision targets, cargo and hatch panels. Only for the browser.
import fieldData from './data/field.json';
import robotData from './data/robot.json';
import { IN, HALF_L, HALF_W } from './field.js';
import { BALL, PANEL } from './game.js';

export function dress(scene, { T, mesh64, lifted, MAT, paint, area, band, BLUE, RED, BLACK, WHITE }) {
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
  // --- cargo
  const round = new T.SphereGeometry(BALL.r, 32, 20), orange = new T.MeshStandardMaterial({ color: '#f47a20', roughness: 0.7 }), seam = new T.MeshStandardMaterial({ color: '#c95c10', roughness: 0.8 }), line = new T.TorusGeometry(BALL.r * 0.992, 0.0035, 6, 48);
  const ball = () => { const m = new T.Mesh(round, orange); m.castShadow = m.receiveShadow = true; m.add(new T.Mesh(line, seam)); const b = new T.Mesh(line, seam); b.rotation.y = Math.PI / 2; m.add(b); return m; };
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
  const discMat = [disc(false), disc(true)], plate = () => { const m = new T.Mesh(discGeo, discMat[0]); m.castShadow = m.receiveShadow = true; return m; }, Y = new T.Vector3(0, 1, 0), dir = new T.Vector3();
  return {
    /** The block CAD of 254, and the colors of its parts. */
    cad: { data: robotData, colors: { Drivebase: '#c4cbcf', 'Turret and elevator': '#eceff0', Carriage: '#4b5459', Arm: BLUE, Intake: '#5b666c' } },
    make: b => b.kind === 'panel' ? plate() : ball(),
    each: (b, m) => { if (b.kind !== 'panel') return; const mat = discMat[b.null ? 1 : 0]; if (m.material !== mat) m.material = mat; }, // null panels have their own face
    /** The place of a piece in a bay or on the loading station. */
    at: (b, to, turn) => { const g = b.bay; if (b.kind === 'panel') { to.set(...g.at.map((v, i) => (v + g.n[i] * 0.35) * IN)); turn.setFromUnitVectors(Y, dir.set(...g.n)); } else to.set(...g.rest.map(v => v * IN)); },
    sample: spec => spec.only === 'panel' ? { mesh: new T.Mesh(discGeo, discMat[0]), kind: 'panel' } : { mesh: new T.Mesh(round, orange), kind: 'cargo' },
    show: () => {},
  };
}
