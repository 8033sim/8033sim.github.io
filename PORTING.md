# Put a robot into the sim

A robot is one **port folder**: `robot.json` (how it works) and one STL for each block (how it looks). One command does the rest:

```bash
npm run port path/to/folder
```

It writes `bots/<id>.json` and `bots/mesh/<id>.json` and puts the robot on the list. Then test it, look at it, and push:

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
**From a design script.** `tools/from_design.py` reads the Python designs of our archetype kit and writes the folders. All 22 archetypes came in this way: `python tools/from_design.py <kit> <out> 07 22`, or `all`. The kit is not in this repo.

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

`time`: seconds since the moment before. `on`: how far the middle of the robot has gone to the wall. `up`: height over level 1, the platform is 19 up (level 2: 6). `tilt`: nose up. `to`: joints, also normal ones. What a step leaves out stays as it was. `edge`: from the middle of the robot to the platform at the start. `face`: the side that goes first, 0 front, 180 back, 90 left. `hang`: it stays in the climb at the end. For our kit, `tools/climbs.py` works the steps out from the shapes.

Poses: `stow` always. Cargo: `load` (station), `floor`, `ship`, `r1` `r2` `r3` (rocket). Hatch panels: `hload` (station), `hship`, `h1` `h2` `h3`. Also `carry` and `hcarry` (stowed with a piece). A robot without the cargo tool only takes panels, and the other way round. Leave out what it cannot do.

## The next game
What stays: the port folder, `tools/port.mjs`, the robot page with its groups, driving, moving blocks, playing together. What changes with the field:
1. `src/rig.js`: `NAMES` and `AIMS`, the poses of the game and the goal of each one.
2. `src/game.js`: the pieces, the goals in `field()`, and what counts as scored (`lands` for thrown pieces, `fits` for placed ones).
3. `tools/port.mjs`: the part "poses" tests each pose against these goals. New kinds of pieces need their tool name there.
4. `src/field.js` and `data/field.json`: the shapes of the field. `src/keys.js` and `src/main.js`: a button for each pose.
5. `test/bots.test.js`: the table `LEVEL`.
6. `src/climb.js`: levels, points and the place of the end game. The path with its steps can stay.
