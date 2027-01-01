# 2023 Charged Up sim

The second game of 8033 SIM. Online play, menus, settings, hosting and the tests of both games are the same as in 2019: see [NOTE.md](../../NOTE.md). Here is only what is different.

One player without a server: `npm run build`, then open `dist/2023.html` with a double-click.

## Controls
The same keys as 2019, with these changes:

| | Keyboard | Gamepad |
|---|---|---|
| Low, middle, high row | U I O or 1 2 3 | A, B, Y |
| Stow arm | P or 4, or the same height again | X, or a short press on D-pad left |
| Align to the left or right | hold Q or E | hold LB or RB |
| Cones / cubes | Z | D-pad down |
| Intake from floor, shelf or chute | X | D-pad right |
| Balance on the charge station | hold C | hold D-pad left |
| Forks down / up (robot 11), gear of a tank with two gears | G | D-pad up |

- Z also tells the human player which piece to give. X picks the place: floor, double substation (shelf) or single substation (chute).
- Align drives to the node by itself, turns the robot to its scoring side and stops when it can score. Then press score. If the robot stands too close for its arm, it first backs off.
- Balance drives on the charge station and levels it. Let go to stop.

## Robots
14 archetypes: our own block designs in Onshape, with ideas from public facts about real 2023 robots. They are not copies of real robots. How a design gets into the sim: [PORTING.md](../../PORTING.md), last part.

- From the block CAD: frame, shapes, joints, reach, heights, scoring side, gear ratios, weight, center of mass.
- The forks of 11 cannot lift it on the charge station. By the numbers it would need about 2300 in lb, and a partner on the forks gives about 400. So the game gives no extra place for them.
- Guesses: joint speed is 80 % of the free speed of the motors, with a limit. Speeds of thrown cubes are picked by the porting tool, with air drag, so they are higher than in the design.

## From real sources
- Field, pieces and charge station: the 2023 manual and FIRST's field CAD. The red half is a mirror of the blue half.
- Cone 653 g, cube 71 g: manual. Inside shape of the cone, its center of mass and how deep it sits on a pole: CAD.
- Points, links, coopertition bonus, ranking points, docked and engaged: manual.

## Guesses
The game pieces were never measured. All of this is in `pieces.js` and `balance.js`, marked with `guess`:
- Grip and bounce of cone and cube, air drag of the cube, how the soft cube brakes on the carpet.
- Weight of the deck of the charge station, and how fast a swing dies out.
- Time of the human player.

## Simplified
- The driver drives in auto too, and there is no pause between auto and teleop.
- No fouls. Only a message when the robot reaches more than 48 in out of its frame.
- A cone snaps on a pole by a rule (place, tilt, speed), up to about 12 in above it. A cube does not change its shape.
- The center of mass of a robot does not move with its arm. So a high arm does not make it tip, and robots that would be risky in reality are not risky here.
- A robot that leans on an undocked partner can still count as docked.

## Tests
`node --conditions=game2023 --test games/2023/test/*.test.js`, and the shared ones in `test/` with the same condition. `ROBOT=a13` in front tests one robot.
