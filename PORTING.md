# Put a robot into the sim

This page is for 2019. For 2023 see [the end of the page](#2023).

A robot is one **port folder**: `robot.json` (how it works) and one STL for each block (how it looks). One command does the rest:

```bash
npm run port path/to/folder
```

It writes `games/2019/bots/<id>.json` and `games/2019/bots/mesh/<id>.json` and puts the robot on the list. Then test it, look at it, and push:

```bash
ROBOT=<id> node --test test/bots.test.js
ROBOT=<id> node --test test/align.test.js
npm run build
```

Give several folders to port several robots. To take a robot out, delete its two files and run `npm run port` without a folder. For playing together the server needs the new robots too: run `aws/up.sh` after the push.

## What the command does by itself
- Turns the CAD axes into the axes of the sim.
- Finds the side that each pose scores to: front, back, left or right.
- Tries ball speeds from 1 to 8 m/s against the real goals of the field, and takes the one that leaves the driver the most room. A pose that can never score is left out.
- Checks that each panel reaches its hatch at the right height.
- Writes a line with `LOOK` for everything that you should check. `NOT PORTED` names the mistake in `robot.json`.

## Two ways to make a port folder
**From a design script.** `games/2019/tools/from_design.py` reads the Python designs of our archetype kit and writes the folders. All 22 archetypes came in this way: `python games/2019/tools/from_design.py <kit> <out> 07 22`, or `all`. The kit is not in this repo.

**By hand, from any block CAD.** In Onshape, put the robot in its start pose. Export each group of parts that moves together as one STL, in inches, with the origin on the floor in the middle of the frame. No wheels and no bumpers: the sim draws them. Then write `robot.json`.

## robot.json
Lengths are in inches, angles in degrees, places in the axes of the CAD. All places are for the robot with every joint at 0.

```json
{
  "id": "my-bot", "number": "23", "name": "My Bot", "group": "Archetypes", "kind": "Full rocket",
  "line": "One sentence about it.", "good": "What it does well.", "weak": "What it does not.",
  "front": [0, -1, 0], "frame": { "l": 28, "w": 28 }, "weight": 110, "cog": 8,
  "drive": { "type": "swerve", "motor": "Kraken X60", "ratio": 7.03, "wheel": 4, "amps": 80 },
  "joints": {
    "Lift":  { "kind": "slide", "range": [0, 58], "speed": 90, "accel": 500 },
    "Wrist": { "kind": "turn", "range": [-100, 10], "speed": 380, "accel": 2000 },
    "Stage": { "kind": "slide", "range": [0, 29], "follow": { "Lift": 0.5 } }
  },
  "bodies": {
    "STAGE":    { "on": "base",     "joint": "Stage", "at": [0, 0, 0],   "axis": [0, 0, 1] },
    "CARRIAGE": { "on": "base",     "joint": "Lift",  "at": [0, 0, 0],   "axis": [0, 0, 1] },
    "HEAD":     { "on": "CARRIAGE", "joint": "Wrist", "at": [0, -6, 14], "axis": [-1, 0, 0] }
  },
  "tools": {
    "cargo": { "body": "HEAD", "at": [0, -14, 22], "way": [0, -1, 0] },
    "panel": { "body": "HEAD", "at": [0, -18, 14], "way": [0, -1, 0] },
    "floor": { "body": "HEAD", "at": [0, -14, 22], "way": [0, -1, 0], "piece": "cargo" }
  },
  "poses": {
    "stow": {}, "floor": { "Wrist": -80 }, "load": { "Lift": 18 }, "hload": { "Lift": 5 },
    "r1": { "Lift": 5 }, "r2": { "Lift": 33 }, "h1": { "Lift": 5 }, "h2": { "Lift": 33 }
  },
  "rules": [{ "joint": "Wrist", "between": [35, 145], "needs": { "Lift": [0, 7] } }],
  "parts": [{ "file": "base.stl", "body": "base", "color": "#48a860" }, { "file": "head.stl", "body": "HEAD", "color": "#e07b30" }]
}
```

| Field | What |
|---|---|
| `id` | small letters, digits and -. The file name, and what other players' browsers get |
| `group` | the button on the robot page. A new name makes a new button by itself |
| `front`, `up`, `units`, `origin` | which way the CAD looks. Normal: front `[0,-1,0]`, up `[0,0,1]`, `in`, `[0,0,0]` |
| `drive` | swerve as above, or `{"type": "tank", "motor", "motors" (each side), "high" (gear ratio), "amps", "wheel", "space" (between axles), "half" (middle to wheel), "drop"}` |
| `joints` | `follow` makes a joint move with others, for example the first stage of a lift. Leave out speed and accel for normal guesses |
| `bodies` | `on`: the block that carries it, or `base`. `at`: a point on the axis |
| `tools` | where the middle of the piece is, and the way it leaves. `"both": true` on cargo: a tray that is open at both ends. On `floor`, `piece` is `cargo` or `panel`, `wide` is half the width of the intake |
| `poses` | only the driven joints that are not 0. A list `[{...}, {...}]` gives several ways, for example front and back |
| `rules` | this joint may be between these angles only while the others are in their range |
| `turret` | the name of the joint that turns to the goal by itself |
| `feed` | seconds that a piece needs from the floor intake to the scoring tool. Add a pose `feed` |
| `climb` | the way up to the HAB, see below |

**Climb.** Joints that only move in the climb get `"climb": true` and `"rest"` (their value while the robot drives) in `joints`. Then `climb` lists the moments of the way up:

```json
"climb": { "level": 3, "face": 0, "edge": 17.75, "steps": [
  { "time": 0, "on": 0, "up": 0, "to": { "Legs": 0 } },
  { "time": 2, "up": 19.1, "to": { "Legs": 20.1 } },
  { "time": 1, "on": 36 }
] }
```

`time`: seconds since the moment before. `on`: how far the middle of the robot has gone to the wall. `up`: height over level 1, the platform is 19 up (level 2: 6). `tilt`: nose up. `to`: joints, also normal ones. What a step leaves out stays as it was. `edge`: from the middle of the robot to the platform at the start. `face`: the side that goes first, 0 front, 180 back, 90 left. `hang`: it stays in the climb at the end. For our kit, `games/2019/tools/climbs.py` works the steps out from the shapes.

Poses: `stow` always. Cargo: `load` (station), `floor`, `ship`, `r1` `r2` `r3` (rocket). Hatch panels: `hload` (station), `hship`, `h1` `h2` `h3`. Also `carry` and `hcarry` (stowed with a piece). A robot without the cargo tool only takes panels, and the other way round. Leave out what it cannot do.

## 2023
```bash
python games/2023/tools/from_design.py <kit> ref/2023/port 03 05     # design scripts of our kit -> port folders
node --conditions=game2023 games/2023/tools/make.mjs a03 a05          # port folders -> games/2023/bots
ROBOT=a03 node --conditions=game2023 --test games/2023/test/robots.test.js
```
- `make.mjs remove a03` takes a robot out. Do not delete the files by hand.
- `LOOK` is a note, `WRONG` is a mistake, and then the robot is not written.
- It checks every pose and the ways between them for collisions with the robot and the field, the limits of the manual for height and reach, and drops or throws a piece many times into each goal. If joints hit each other on the way, it looks for a rule by itself, for example "Lift waits for Arm".

## The next game
Shared and ready: driving, moving blocks, pages, menus, settings, online play, server, hosting. The build, the picker page and the server find a game by its folder. Do this, in this order:
1. Copy the file names of `games/2023/` to `games/<year>/` and write down first what each file gives to the others, as in `games/2023/CONTRACT.md`. With that list several people or agents can work at the same time.
2. Add the year to `package.json` (`imports`), `build.mjs` (`GAMES`) and `.github/workflows/pages.yml`.
3. `field.js`, `look.js`, `tools/pack.py`: the field from FIRST's field CAD.
4. `pieces.js`: the game pieces. Measure the real ones: weight, grip, bounce.
5. `game.js`, `score.js`: rules and points from the manual. `poses.js`, `keys.js`, `ui.js`, `start.js`: poses, buttons, texts, starting spots.
6. One simple robot made by hand (`tools/designs/b01.mjs`) is enough to play. The archetypes come later.

Learned with 2023:
- The field can be a mirror (2023) or turned half a turn (2019): `MIRROR` in `start.js`.
- Robots need more kinds of scoring than the first plan had: throwing, scoring from the floor intake, pieces that slide inside the robot. Plan them in `poses.js` from the start.
