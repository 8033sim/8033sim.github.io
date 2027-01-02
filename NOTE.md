# 2019 Deep Space sim, and what both games share

2023 Charged Up has its own notes: [games/2023/NOTE.md](games/2023/NOTE.md).

Open `dist/2019.html` with a double-click. No server, no internet, one player. Singleplayer on the title screen opens the setup: robot, alliance, starting spot, driver station. Then Start match.

The look is in the style of FRS Simulator. All code, pictures and texts are our own. The letters come from fonts on the computer, so they look a little different on Windows.

## Play together
Up to 6 players, 3 against 3. This needs the web version, not the file.
1. One player opens Multiplayer, types a name and presses Create room. The page shows a code with 4 letters.
2. The others open Multiplayer, type the code and press Join, or open the link from Copy link.
3. Everybody picks an open place on an alliance, a robot and a starting spot. The first player is the host and starts the match.

- The host can drag a player to another place, also on the other alliance, for example for 3 against 0. Or click the player, then the place. Dropped on another player, the two swap. Not during a match.
- Each alliance fills the side bays of its own cargo ship, with cargo or with null panels: one choice for all side bays. The host can set both.
- Only the host can start, restart or end a match. The others can leave, and can join a match that is running.
- The menu does not pause a game with others. A lost connection, or a reload of the page, keeps the robot for 30 seconds.
- The number in ms is the network delay.
- The server decides what happens. Each browser also runs the physics itself, so the own robot reacts at once, and then follows the server in small corrections.

Same Wi-Fi, without AWS: `npm run build`, then `HOST=0.0.0.0 node dist/server.mjs`. It prints the address for the others. Many school networks block this.

On AWS: `aws/up.sh` puts it online or sends a new version (this ends running matches), `aws/down.sh` removes all of it. It makes one c8a.medium server, a fixed address, a CloudFront web address with https and a private bucket. About 44 dollars a month. Anybody with the link can open it, search engines are told not to list it.

**Online since 2026-12-30: https://d1pez7q1n4239r.cloudfront.net** (region us-west-2). At most 6 players in one game, and 4 games with 12 players in total at the same time. It runs on a c8a.medium: with 12 players in two full games it kept full speed and was 31% busy. The t3.small before it was too slow for 12. Change the limits in `aws/settings.json`, then run `aws/up.sh`: the link gives an error for about half a minute. When a match starts, other running games can stop for half a second.

**GitHub Pages** gives out the page only: it cannot run the game server. Singleplayer works there alone. For playing together the page connects to the server on AWS, address in `src/online.js`. So that server must keep running, and a change to the network code must go to both: push to GitHub and run `aws/up.sh`.

`/health` behind the web address shows the games, the players and how busy the server is.

## Controls
| | Keyboard | Gamepad |
|---|---|---|
| Drive | W A S D, up and down arrows | left stick |
| Turn | J L, left and right arrows | right stick |
| Intake | hold Shift or F | hold LT |
| Score cargo or place a panel | K or Space | RT |
| Rocket low, middle, high | U I O or 1 2 3 | A, B, Y |
| Cargo ship | P or 4 | X |
| Stow arm | the same height again | the same height again, or a short press on D-pad left |
| Align to the left or right hatch | hold Q or E | hold LB or RB |
| Climb, near the own HAB | hold C | hold D-pad left |
| Cargo / hatch panels | Z | D-pad down |
| Intake mode, floor or station | X | D-pad right |
| Flip the view behind the robot: to the field, or to the own wall | V | press right stick |
| Pause | Esc | Back |
| Restart match | R | Start |
| Slow mode on or off | B | press left stick |
| Tank gear, only 254 as a tank | G | D-pad up |
| Show stats | . | |
| Full screen | Y | |

The keys are the same as in FRS Reefscape. Z is its Coral / algae, X its Intake mode. Different: B is slow mode (FRS: score breakdown), G is the tank gear. C is the climb. The list is also in Settings, Keyboard.

Rumble: the controller shakes once when the robot takes a game piece, from the floor or from the station. On or off and the strength are in Settings, Controller (normal: on, 60 %). It stays quiet while the keyboard drives. The browser must support it, otherwise the page says so. test/rumble.test.js checks it.

## Menus
- Controller: left stick or D-pad moves the highlight, A selects, B goes back, LB and RB change the tab in Settings and the group on the robot page, the right stick scrolls. Start starts the match, Y changes the robot, X changes the alliance.
- Keyboard: arrow keys, Enter, Esc.
- Starting spot: press A (or Enter) on the small field, then move with the left stick and turn with the right stick. B lets go.
- Room code and name with a controller: press A on the field, up and down change the letter, right goes to the next one. A on a full room code joins.
- src/menu.js has the rules, test/menu.test.js checks them. The robots on the pages are drawn live (turntable in src/scene.js), and stand still if the computer is set to reduce motion.

## Cargo and hatch panels
- V turns the view behind the robot around: to the field, or to the own wall (2023: the grids). W always drives away from the camera. Who holds a stick during the flip keeps driving the same way until it is let go. In 2023 left and right of the auto align change with the view. The cameras Driver station and Top are in the settings, V goes back from them (src/view.js).
- Z changes between cargo and hatch panels. X changes where cargo comes from: the floor or the loading station. Both stay, also after scoring and after a restart. The bottom left corner shows them.
- Hatch panels: the empty robot gets its arm ready by itself close to the own loading station (4 m), and picks the panel up by touching it. The intake takes panels and no cargo. 1323 and 2910 also take panels from the floor.
- Cargo: hold the intake. X only matters for 254, 2767 and 971. The others take all cargo from the floor, also at the station.
- A stowed arm stays down until the robot leaves the station.

## Auto align
- Hold the button. The robot drives to the goal by itself, turns to it and stops when it can score. Then press score.
- Left and right pick between the two hatches of a rocket, as seen when looking at the rocket, or the two front bays of the ship. Other goals: the closest one.
- With no height chosen it takes the closest low spot, or the loading station if the robot is empty.
- It has no path planning. It goes around the front of a rocket, but not around the cargo ship, other robots or loose cargo.
- Tests: 18 random starts for each robot and goal. The swerves nearly always scored, the tank robots 15 to 18 of 18.

## Climb
- Hold C near the own HAB. The robot drives in front of the platform by itself, turns, and climbs. Let go to stop, hold again to go on. Steer after letting go, and it goes back down. Shooting and the arm are off meanwhile.
- With a climb: the six team robots, and the archetypes 01, 04, 07, 09, 11, 12, 13, 14, 19, 20, 21 and 22. 21 climbs to level 2, the others to level 3. 254, 2767, 13 and 20 stay hanging or standing in the climb at the end, the others drive on the platform.
- 13 lifts a partner too. 13 climbs first and stops with its forks on level 1. The partner drives over the forks, up to the platform. Then the driver of 13 holds C again.
- Points: 3, 6 or 12 for HAB level 1, 2 or 3, for each robot (manual 5.3). In a match they count in the last 30 s and only if the robot left its HAB once. In practice always. A robot without a climber can park on level 1.
- There is room for one robot on level 3. If another robot is in the way, the climb waits.
- The robot follows a fixed path (`games/2019/climb.js`), it is not free physics: it cannot fall, slip or be pushed while it climbs. So the climbs are safer here than on a real robot.
- Paths of the archetypes: from the climber in the block CAD, feet stay on level 1, arms stay on the platform (`games/2019/tools/climbs.py`). The times, 4 to 9 s without the way to the HAB, are estimates.
- Climbers of the team robots: guesses, drawn as simple blocks. Known are only the kinds: 254 suction, 971 stilts, 3647 pogo stick, 2910 pushes down in front and lifts the rear, 1323 legs, 2767 its suction tool. That 1323 and 2767 reached level 3 is a guess too.
- Tests: `test/climb.test.js`, and `ONLY=climb` in `test/net.test.js`.

## Robots
One table, `games/2019/robots.js`, has everything that differs between robots. Settings, Robot shows what is known about the robot in use.

| Robot | Type | From the team itself |
|---|---|---|
| 254 Backlash | turret, elevator, arm | technical binder: frame, tank gears, turret, elevator speed, arm length |
| 1323 ETR13 | swerve, tall straight elevator | robot code (github Team1323/2019DeepSpace): size, 12.5 ft/s, elevator travel, speed and all heights, half speed with the lift up |
| 2910 Jordan | swerve, one arm, low goals only | robot code (FRCTeam2910/2019CompetitionRobot-Public): wheel spacing, 12 ft/s, arm speed and angles. CAD picture on Chief Delphi |
| 2767 Airtight | swerve, sideways elevator, suction arm | robot code (strykeforce/deepspace): elevator heights and speed, arm speed and angles |
| 3647 MAUL | tank, sideways elevator, arm with two ends | technical binder on Chief Delphi: 16.4 ft/s, wheels, gears, 60 degree panel tool |
| 971 Tachyon | small tank, quick elevator, suction wrist | robot code (frc971/971-Robot-Code): wheel spacing, weight, gears, travel, speeds, angles |

Guesses for the five new robots:
- Frame size of 2910, 2767, 3647 and 971. Weight of 1323, 2910 and 2767. All motor current limits. Swerve motors: a NEO with the ratio that gives the known speed. 2767's drive speed is a guess.
- Where the parts sit on the frame. 1323's floor intake for cargo behind and for panels in front, and 2767's front intake, are guesses from pictures and names in the code.
- Speed of 3647's elevator and arm: worked out from the gears in the binder, about 80% of the free speed.
- Length of the arms, joint accelerations where the code has none, time for a handoff inside the robot.
- They are block models drawn for the sim. They are not copies of the teams' CAD, and they are not in Onshape. Only the 254 robot is.

## Archetypes
The robot page has two groups: Teams and Archetypes (click, or LB and RB). The 22 archetypes are our own block designs, not real robots. [PORTING.md](PORTING.md) tells how they got in, and how to add one.

- From the block CAD: frame, shapes, joints, reach, heights, which side scores, gear ratios, weight, center of mass.
- Guesses: joint speed is 80% of the free speed of the motors, with a limit (95 in/s, 400 °/s). Ball speeds are picked by the porting tool, not by the design. Time from the floor intake to the scoring tool 0.9 to 1 s for 02, 10 and 11. Frame of the wheels and current limits as for the team robots.
- Not in the sim: suction that leaks, jams, and a high lift that makes a robot tip.
- 11 and 14 only take panels, 12 only takes cargo. Z does nothing there, and they always start with their own piece.
- Robots without a floor intake take cargo from the station also when X says floor.
- 06 and 17 are tanks that can score to the side. Auto align drives them beside the goal and then turns. 17 uses its sides only if it already stands beside the goal.
- 10 throws from the floor. The high port needs the robot about 22 in from the rocket and has little room for mistakes, as in the design.
- Tests: every archetype scores at each place that it can reach, on both sides of the field, takes pieces from station and floor, and plays online (`test/bots.test.js`, `ONLY=bots` in `test/net.test.js`). Auto align: 16 to 18 of 18 random starts.

## Field and game, from real sources
- Field shapes: FIRST's simplified field CAD. Colors, stripes, nets and vision targets: pictures in the 2019 manual, without the logos.
- Driver stations: 2019 manual 4.8.1. 3 ft of diamond plate, 3 ft 6 in of clear plastic, shelf, E-stop, team sign, team light, timer in station 2. Only the driving team has its number on the sign. Seen from station 2 the timer is hidden, because it covered the field.
- Ports, bays, hatches, chute, 150 s match, 6 cargo per depot, panels in the stations: 2019 manual and field CAD.
- Points come from the state of the field: 2 for a panel, 3 for cargo in a bay with a panel. A null panel gives no points but holds cargo.
- Cargo falls out of a bay without a panel. The cargo ship holds its cargo for the first 15 s.
- 254 had no separate panel gripper: the wheels on the jaws go into the hole of the panel. The sim does the same.
- The hall is own art in the mood of the MoSim pictures. Stands, people and FTA desk are only for the look.

## Guesses
- 254 robot weight 125 lb (binder gives only a goal of 90 to 110). Battery and bumpers 28 lb. Swerve on it: Kraken X60, 6.75:1, 80 A. The real one had tank drive: switch it in Settings, Robot.
- 254's elevator goes 4 in higher than in the block CAD, so that it reaches the high hatch. The binder says it reaches all levels, but gives no height.
- Carpet grip 1.1. Cargo: 1 lb, bounce, rolling, speed out of the intake. Panel: 1 lb.
- A panel sticks if it is within 3 in to the side, 4 in away and 20 degrees (3647: 60).
- A ball may miss the middle of a rocket port by 3.5 in and still go in.

## Simplified
- The sandstorm is only 15 s on the clock: the driver drives from the start. The clock starts with the first move.
- The setup lets the robot start anywhere on its half for practice, and says if it is not a legal match start.
- No fouls. Robots can push each other, but there are no penalties. Limits for extension outside the frame are not checked.
- A ball goes through the port, and a panel onto the hatch, by a rule and not by contact.
- The arm hits the field, but not loose cargo, other arms or its own robot. A high lift does not make the robot tip more easily.
- In practice the human player never runs out. In a match there are 11 cargo and 19 panels.

## Known faults
- A robot can get stuck half on the edge of the HAB or depot, mostly with tank drive: 2 times in 9 minutes of random driving with tanks, 0 times in 9 minutes with swerves. The only way out is Restart (R).
- At the high rocket port with 254, from about 12 in away, it can say Ready and the ball still misses.
- With a tank robot, auto align sometimes stops short, mostly at the high rocket hatch and the loading station. Let go, back up and hold again.
- Never tried with a real gamepad, only with a simulated one. So how strong the rumble feels is not checked.
- Playing together was tested with computer players with added delay up to 220 ms there and back, and online from one house, never with real people far away. In a push between two robots, small jumps can be seen when the delay is long. Short stalls of the Wi-Fi do not move the game clock.
- With 6 robots on a slow laptop the picture gets less sharp, and then loses its shadows, to keep the speed.

## For changes
`npm run build` makes the file, `npm test` runs all tests, `ROBOT=1323 node --test test/robots.test.js` or `test/align.test.js` tests one robot (ported ones: `test/bots.test.js`, several with commas), `node test/random.mjs 1323 4 1` drives at random for 4 minutes. `node test/bots.mjs ws://localhost:8080/play CODE 3 60` lets 3 computer players join a game for 60 seconds.
