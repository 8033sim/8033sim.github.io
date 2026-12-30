// The picture of one robot: the block CAD for 254, and block models from the table in robots.js for the others.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import robotData from '../data/robot.json';
import { IN } from './field.js';
import { ROBOT } from './drive.js';

const R = Math.PI / 180;
function numberPlate(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '700 118px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 70);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return new T.Mesh(new T.PlaneGeometry(16 * IN, 4 * IN), new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
}
const tire = new T.MeshStandardMaterial({ color: '#3a4348', roughness: 0.9 }), hub = new T.MeshStandardMaterial({ color: '#f28c28', roughness: 0.6 });

export function makeRobot(spec, mesh64, colors) {
  const group = new T.Group(), node = {}, bumperMat = new T.MeshStandardMaterial({ color: '#888', roughness: 0.95, side: T.DoubleSide });
  const add = (name, parent, x = 0, y = 0, z = 0) => { const n = node[name] = new T.Group(); n.position.set(x * IN, y * IN, z * IN); parent.add(n); n.userData.y = n.position.y; return n; };
  const grip = new T.Object3D(), plate = new T.Object3D();
  if (spec.cad) {
    const chain = ['base', 'turret', 'carriage', 'arm', 'intake'], zero = { base: [0, 0, 0], ...robotData.joints };
    chain.forEach((name, i) => { const up = chain[i - 1]; add(name, up ? node[up] : group, ...(up ? zero[name].map((v, j) => v - zero[up][j]) : [0, 0, 0])); });
    for (const s of [1, -1]) add('jaw' + s, node.intake, ...zero['jaw' + s].map((v, j) => v - zero.intake[j]));
    for (const p of robotData.parts) {
      const g = mesh64(p.mesh); g.translate(...zero[p.joint].map(v => -v * IN));
      node[p.joint].add(new T.Mesh(g, p.name === 'Bumpers' ? bumperMat : new T.MeshStandardMaterial({ color: colors[p.name] ?? p.color, roughness: 0.5, side: T.DoubleSide })));
    }
    const plateMat = new T.MeshStandardMaterial({ color: colors.Intake, roughness: 0.5 });
    for (const s of [1, -1]) { const m = new T.Mesh(new T.BoxGeometry(12.6 * IN, 0.5 * IN, 2 * IN), plateMat); m.position.set(5.45 * IN, 0, s * 2 * IN); m.rotation.y = -s * Math.atan2(4, 10.9); node['jaw' + s].add(m); }
    const bar = new T.Mesh(new T.BoxGeometry(1.8 * IN, 0.5 * IN, 13 * IN), plateMat); bar.position.x = 2.2 * IN; node.intake.add(bar);
    node.intake.add(grip, plate);
  } else {
    add('base', group); add('stage', group); add('carriage', group); const yaw = add('yaw', node.carriage, spec.base[0], spec.base[1]); yaw.rotation.y = (spec.plane ?? 0) * R; add('tool', yaw);
    const [hx, hy] = spec.hinge ?? [0, 0]; add('mouth', group, hx, hy);
    const lots = {}; // one mesh for each color of a moving part
    for (const p of spec.model) {
      const g = p.shape === 'box' ? new T.BoxGeometry(...p.size.map(v => v * IN)) : new T.CylinderGeometry(p.size[0] * IN, p.size[0] * IN, p.size[1] * IN, 22);
      if (p.along === 'z') g.rotateX(Math.PI / 2); if (p.along === 'x') g.rotateZ(Math.PI / 2); if (p.turn) { g.rotateX(p.turn[0] * R); g.rotateY(p.turn[1] * R); g.rotateZ(p.turn[2] * R); }
      g.translate(...p.at.map(v => v * IN)); ((lots[p.node] ??= {})[p.color] ??= []).push(g);
    }
    for (const n in lots) for (const color in lots[n]) node[n].add(new T.Mesh(mergeGeometries(lots[n][color]), new T.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.08 })));
    // bumpers: 3 1/4 in around the frame, open in front if the robot takes cargo inside
    const { l, w } = spec.size, b = ROBOT.bumper, h = ROBOT.high - ROBOT.low, y = (ROBOT.high + ROBOT.low) / 2, gap = spec.gap ?? 0, list = [], bar = (sx, sz, x, z) => { const g = new T.BoxGeometry(sx * IN, h * IN, sz * IN); g.translate(x * IN, y * IN, z * IN); list.push(g); };
    bar(l, b, 0, (w + b) / 2); bar(l, b, 0, -(w + b) / 2); bar(b, w, -(l + b) / 2, 0); if (gap) for (const s of [1, -1]) bar(b, (w - gap) / 2, (l + b) / 2, s * (w + gap) / 4); else bar(b, w, (l + b) / 2, 0);
    for (const s of [1, -1]) for (const k of [1, -1]) { const g = new T.CylinderGeometry(b * IN, b * IN, h * IN, 24); g.translate(s * l / 2 * IN, y * IN, k * w / 2 * IN); list.push(g); }
    group.add(new T.Mesh(mergeGeometries(list), bumperMat)); node.tool.add(grip); (spec.rear ? group : node.tool).add(plate);
  }
  const put = (o, [d, up, more = 0]) => o.position.set((d * Math.cos(more * R) - up * Math.sin(more * R)) * IN, (d * Math.sin(more * R) + up * Math.cos(more * R)) * IN, 0);
  put(grip, spec.hold); if (spec.rear) { plate.position.set(-spec.rear[0] * IN, spec.rear[1] * IN, 0); plate.rotation.z = Math.PI / 2; } else { put(plate, spec.panel); plate.rotation.z = (spec.panel[2] - 90) * R; } // the axis of a panel is its y axis
  group.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  const halfL = spec.size.l / 2 + ROBOT.bumper + 0.03, halfW = spec.size.w / 2 + ROBOT.bumper + 0.03;
  for (const [x, z, turn] of [[halfL, 0, 90], [-halfL, 0, -90], [0, halfW, 0], [0, -halfW, 180]]) { if (spec.gap && x > 0) continue; const n = numberPlate(spec.team); n.position.set(x * IN, 4.75 * IN, z * IN); n.rotation.y = turn * R; group.add(n); }

  const set = (turret, lift, arm, wrist, jaw, mouth) => {
    if (spec.cad) {
      for (const s of [1, -1]) node['jaw' + s].rotation.y = s * jaw * 30 * R; // closed: both wheels go into the 6 in hole of a panel
      node.turret.rotation.y = turret * R; node.carriage.position.y = node.carriage.userData.y + lift * IN; node.arm.rotation.z = arm * R; node.intake.rotation.z = wrist * R; return;
    }
    node.stage.position.y = lift / 2 * IN; node.carriage.position.y = lift * IN; node.tool.rotation.z = wrist * R;
    if (spec.hinge) { const [, , out, up] = spec.hinge; node.mouth.rotation.z = Math.sign(spec.mouth[0]) * (up + (out - up) * mouth) * R; }
  };
  let wheels = [];
  const setWheels = (modules, radius) => {
    for (const w of wheels) group.remove(w.at);
    wheels = modules.map(() => {
      const at = new T.Group(), spin = new T.Group(), body = new T.Mesh(new T.CylinderGeometry(radius, radius, 1.5 * IN, 28), tire); body.rotation.x = Math.PI / 2;
      spin.add(body); for (let i = 0; i < 3; i++) { const s = new T.Mesh(new T.BoxGeometry(radius * 1.5, 0.4 * IN, 1.56 * IN), hub); s.rotation.z = i * Math.PI / 3; spin.add(s); }
      at.add(spin); body.castShadow = true; group.add(at); return { at, spin };
    });
    placeWheels(modules);
  };
  const placeWheels = modules => modules.forEach((m, i) => { const w = wheels[i]; w.at.position.set(m.x, m.y + m.up, m.z); w.at.rotation.y = -m.angle; w.spin.rotation.z = -m.roll; });
  return { spec, group, grip, plate, set, setWheels, placeWheels, bumperMat };
}
