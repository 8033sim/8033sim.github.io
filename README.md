# 8033 SIM

A 3D driving sim of the 2019 FRC game, Destination: Deep Space. It runs in the browser: 6 robots of real teams and 22 robot archetypes, single player, or up to 3 against 3 with a room code. Made for driver practice by FRC team 8033. Not an official FIRST product.

## Run it on your computer
```bash
npm install
npm run build
node dist/server.mjs
```
Then open http://localhost:8080. Or open `dist/DeepSpaceSim.html` with a double-click for single player only.

## Where it runs
- **The page:** GitHub Pages. Every push to `main` tests, builds and publishes it (`.github/workflows/pages.yml`).
- **Playing together:** a small game server on AWS (`server/`, `aws/`). GitHub Pages cannot run a server. The page finds it through the address in `src/online.js`.

## Folders
| Folder | What |
|---|---|
| `src` | the game: physics, robots, field, pages, keys |
| `bots` | the ported robots, made by `tools/port.mjs` |
| `server` | the game server |
| `data` | field and robot shapes |
| `test` | tests, `npm test` |
| `aws` | puts the server on AWS |

How to put a new robot into the sim: [PORTING.md](PORTING.md).

Controls, robots, sources, guesses and known faults: [NOTE.md](NOTE.md).

Uses [three.js](https://threejs.org) (MIT) and [Rapier](https://rapier.rs) (Apache 2.0).
