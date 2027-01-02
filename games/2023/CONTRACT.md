# 2023 Charged Up: who builds what, and how the parts fit

One repo, two games. `src/` and `server/` are shared. `games/2019/` and `games/2023/` hold what belongs to one game. Shared code imports a game file as `#game/field.js`. Node picks the game with a condition: `node --conditions=game2023 --test games/2023/test/x.test.js`. Without it `#game` is 2019. esbuild: `conditions: ['game2023']`. Files of a game import shared code as `../../src/drive.js`, and files of their own game as `./x.js`.

Look at the same file in `games/2019/` first: same style (dense, short names, one comment line that says what a thing is), same axes, same units.

**Axes.** Field: x along the field (blue wall at -x, red wall at +x), y up, z across. Blue drivers look along +x, +z is their right hand. Robot: x forward, y up, z right. heading: turn about up, 0 looks along +x, positive is to the left. Lists of places are in inches, physics is in meters (`IN = 0.0254`). Quaternions `{x,y,z,w}`.

**The 2023 field is mirrored, not turned:** red = blue with x -> -x and the SAME z. (2019 was turned half a turn.) The three grids of both sides are at the same z, the loading zones too. Expected from the official tag places, check it with the CAD: cube columns at z = 115.6, 49.6, -16.4; double substation in the middle z = -108; HALF_L about 325.6, HALF_W about 157.75. A blue robot takes pieces at the red end, near its own loading zone (x > 0, z < -58).

**Ground rules**
- Only write your own files (list below). If you need a change in another file, say so in your report, or ask the owner with SendMessage.
- Do not commit, push, stash, reset or switch branch. Do not install anything. No big files. Scratch folder (git ignores it): `ref/2023/work/<your part>/`.
- The computer has 8 GB. One heavy process at a time for you. Scripts and tests finish within about a minute.
- No Onshape and no downloads. The manual is `ref/2023/manual/manual.txt` (text with page marks) and `manual.pdf`. The field CAD is `ref/2023/field.npz` + `field.npz.json`: triangles for each shape, and the list of parts with name, shape number and matrix (mm). `games/2019/tools/pack.py` shows how to read them. Python with numpy and OCP: `~/AgentShape/.venv/bin/python`.
- This is a rehearsal for a new season: build from the manual and the field CAD only. Do not look up real 2023 robots, other sims or strategy articles.
- Every number that is not from the manual or the CAD is a guess: mark it `guess` in a comment.
- No names of persons, emails or home paths in files. Comments and docs in simple, short English. Own art only, no logos.
- Write real tests that would catch mistakes, and say honestly what does not work.

## Files and owners
| Part | Files |
|---|---|
| field | `games/2023/field.js`, `games/2023/look.js`, `games/2023/data/field.json`, `games/2023/tools/pack.py`, `games/2023/test/field.test.js`, and in `src/arena.js` only what ties it to the 2019 stations |
| physics | `games/2023/pieces.js`, `games/2023/balance.js`, `src/drive.js`, `games/2023/test/pieces.test.js`, `balance.test.js` |
| robots | `games/2023/robots.js`, `games/2023/poses.js`, `games/2023/bots/**`, `games/2023/tools/` (not pack.py), `games/2023/test/robots.test.js` |
| rules | `games/2023/game.js`, `games/2023/score.js`, `games/2023/test/game.test.js`, `score.test.js` |
| main | everything else in `src/`, `server/`, `build.mjs`, `games/*/ui.js`, `games/*/keys.js`, `games/2019/**`, docs |

## field.js
```js
export const IN, HALF_L, HALF_W;
export function fieldPieces()  // as 2019: list of { kind: 'box' | 'hull' | 'tape', ..., name, solid, side }. Static things only. The charge stations are NOT in it
export const NODES  // 54. i = (side === 'red' ? 27 : 0) + row * 9 + col
//  { i, side, row: 0 | 1 | 2, col: 0..8 (along +z), grid: 0..2, kind: 'hybrid' | 'cone' | 'cube', at: [x, y, z], n: [1, 0, 0] (out of the grid, to the robot), half: [dx, dz] }
//  at: cone = top of the pole, cube = middle of the shelf surface, hybrid = middle of the spot on the carpet
export const SHELVES  // 4 (double substation): { i, side, at: middle of the top surface of the shelf when it is out, n, half: [dx, dz] }
export const CHUTES   // 2 (single substation): { i, side, at: middle of the lower edge of the opening, n, half: width / 2, tall }
export const MARKS    // 8 staging marks: { i, side, at: [x, 0, z] }, ordered along +z for each side
export const STATIONS // 2 charge stations: { side, at: [x, 0, z] middle, half: [24, 48] (x, z), top: 9.125, most: 15 (degrees), ramp: 15.125, ... }
export const WALL     // where the three driver stations are: { mid: z, wide } for arena.js
export const inside = (zone, side, x, z) => bool   // zone: 'community' | 'loading', inches
```
## look.js (only the browser)
```js
export function dress(scene, kit)  // kit: { T, mesh64, lifted, MAT, paint, BLUE, RED }
// returns { pieces: field => [Object3D for each entry of field.all], show(field, seconds) } : show moves the charge stations, shelves and lights every frame
```
## pieces.js
```js
export const CONE, CUBE   // { kind, mass (kg), ... sizes in inches }
export function makePiece(R, world, kind, i)  // { i, kind, body, where: 'none', since: 0, pile: null, spin: true }; body origin: middle of the cube; for the cone the point on its axis at half height. Cone axis = +y of the body, tip up
export function air(piece, dt)      // drag and carpet, each step for a free piece
export function lands(node, piece)  // does this free piece come to rest in the node now? By place, tilt and speed
export function rest(node, piece, n) // { p: [m], q } where it lies there. n: how many pieces are below it in the same node
export const lying = piece => 'up' | 'side'   // a cone that stands or lies. Also { tip: [x, z] } where the tip points, if it lies
```
Collision groups as in 2019: pieces `0x00020003`, field `0x0001`, robots see `games/2019/game.js` and `src/drive.js`.
## balance.js
```js
export class Balance {
  constructor(R, world, station)   // one of STATIONS. A real body on a hinge, the ramps follow it
  before(); after();               // called around world.step()
  angle; rate;                     // rad: + means that the +x edge is up
  get level();                     // within 2.5 degrees
  set(angle, rate);                // for the network
  holds(sim)                       // { on: bool (touches it), other: bool (touches something else that is not a robot), by: [bodies of the robots it touches] } for a DriveSim
  parts()                          // for the picture: [{ name: 'deck' | 'ramp-' | 'ramp+', p: [m], q }]
}
```
`src/drive.js`: a wheel that stands on a moving body feels the speed of that body, and pushes back on it. 2019 must drive exactly as before.
## robots.js, poses.js, bots/
Same bot files as 2019 (`rig`, `joints`, `poses` with `ways`). Differences:
- Tools: `cone`, `cube`, and if there is a separate floor intake `floor` (with `pieces: ['cube', 'cone']`, `wide`). Each `{ body, at, way, up }`. `at`: middle of the piece (cone: on its axis at half height). `way`: the direction in which it leaves. `up`: from the base of the cone to its tip. A robot can lack `cone` or `cube`.
- Poses: `stow`, `carryCone`, `carryCube`, `floorCone`, `tipCone` (cones that lie), `floorCube`, `shelfCone`, `shelfCube`, `chuteCone`, `chuteCube`, `lowCone`, `midCone`, `highCone`, `lowCube`, `midCube`, `highCube`, `feedCone`, `feedCube` (inside the robot). Leave out what it cannot do. `stow` is always there.
- A way: `{ to: {joint: value}, face: degrees, stand, side }`. `stand`: inches from the middle of the robot to the `at` of the goal, seen from above, when it is in the right place. A scoring pose has `out`: speed in m/s with which the piece leaves (0 or small: it is dropped). For the cone the release puts its axis nearly upright and the base 1 to 4 in over the top of the pole.
- More in a way: `tool: 'floor'` (the piece leaves from the floor intake), `lying: true` (the cone lies on the shelf), `shot: true` (thrown), `clear`: so many inches before the spot the arm must be up already, auto align waits there.
- `rig.feed`: seconds that a piece needs from the floor intake to the scoring tool, or back. `rig.forks`: shapes that partners can drive on, they are there only in the pose `forks`.
- `poses.js` exports `NAMES` (pose -> text) and `AIMS` (pose -> { row, piece } or 'shelf' or 'chute'). `src/rig.js` uses them.
- `robots.js` exports `ROBOTS`, `GROUPS`, `groupOf`, `robotById`, as 2019.
## game.js
`Field` and `Game` keep the public members of `games/2019/game.js` that shared code uses. Field: `R world t clock running match over remote robots all score`, `newField(match) step() remove(g) code(b) setCode(b, code) sum() left`, and new: `extra()` -> array of whole numbers for the network (stocks, charge station angle and rate, what was scored in auto, ...), `setExtra(array)`, `setup` (object with the choices from the waiting room, made by `cleanSetup(d)` that game.js exports). Game: `sim side id f start puppet up dir hab j pose poses flip held caught event phase ready aimed pilot climbs sucking count points cycle back next busy off rig spec autoAim`, `use() fresh() load() newField(m) step() before() setMode(mode, feed) intake(on) setAlign(side) setClimb(on, back) choose(name) toggle(name) shoot() setPose(name) go() setUp(v) rank()`.
- Driver asks for `low`, `mid`, `high`, `stow`. The game adds Cone or Cube from what the robot holds.
- `setMode(cube, feed)`: cube true / false = the piece that the driver wants, feed 0 floor, 1 shelf (double substation), 2 chute (single substation). The human player gives that piece.
- `score.js`: pure functions, no physics: nodes -> points, links, bonus points.
