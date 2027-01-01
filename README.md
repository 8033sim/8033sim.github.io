# 8033 SIM

A 3D driving sim of two FRC games: 2019 Destination: Deep Space and 2023 Charged Up. It runs in the browser, single player, or up to 3 against 3 with a room code. 2019 has 6 robots of real teams and 22 robot archetypes, 2023 has 14 archetypes. Made for driver practice by FRC team 8033. Not an official FIRST product.

## Run it on your computer
```bash
npm install
npm run build
node dist/server.mjs
```
Then open http://localhost:8080. Or open `dist/2019.html` or `dist/2023.html` with a double-click for single player only.

## Where it runs
- **The page:** GitHub Pages. Every push to `main` tests, builds and publishes it (`.github/workflows/pages.yml`).
- **Playing together:** a small game server on AWS (`server/`, `aws/`). GitHub Pages cannot run a server. The page finds it through the address in `src/online.js`.

## Folders
| Folder | What |
|---|---|
| `src` | what both games share: driving, robots, pages, keys, online play |
| `games/2019`, `games/2023` | one game each: field, pieces, rules, robots, tools and its own tests |
| `server` | the game server |
| `test` | tests, `npm test` |
| `aws` | puts the server on AWS |

How to put a new robot into the sim: [PORTING.md](PORTING.md).

Controls, robots, sources, guesses and known faults: [NOTE.md](NOTE.md) for 2019 and everything shared, [games/2023/NOTE.md](games/2023/NOTE.md) for 2023.

Uses [three.js](https://threejs.org) (MIT) and [Rapier](https://rapier.rs) (Apache 2.0).
