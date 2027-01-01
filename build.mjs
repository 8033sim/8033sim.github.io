// Makes dist/: index.html (choose a game), one page for each game that also opens without a server, and server.mjs, the game server for playing together.
// node build.mjs 2019  makes only that game. The server then knows only that game.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const only = process.argv.slice(2), GAMES = ['2019', '2023'].filter(g => existsSync(`games/${g}/ui.js`) && (!only.length || only.includes(g)));
const same = { bundle: true, minify: true, write: false, loader: { '.json': 'json' }, logLevel: 'warning', legalComments: 'none' }, node = { ...same, format: 'esm', platform: 'node', target: 'node20' };
const text = r => r.outputFiles[0].text, css = readFileSync('src/style.css', 'utf8'), rules = g => ({ conditions: [`game${g}`] }); // #game/... means the folder of this game, see package.json
const pages = Promise.all(GAMES.map(async g => [g, text(await build({ ...same, ...rules(g), entryPoints: ['src/main.js'], format: 'iife', target: 'es2022' }))])), rooms = Object.fromEntries(await Promise.all(GAMES.map(async g => [g, text(await build({ ...node, ...rules(g), entryPoints: ['server/rooms.js'], external: ['@dimforge/rapier3d-compat'] }))])));
const put = { name: 'rooms', setup: b => { b.onResolve({ filter: /^#rooms\// }, a => ({ path: a.path.slice(7), namespace: 'rooms' })); b.onLoad({ filter: /.*/, namespace: 'rooms' }, a => ({ contents: rooms[a.path] ?? 'export const Rooms = null;', resolveDir: process.cwd() })); } };
const server = text(await build({ ...node, entryPoints: ['server/server.js'], plugins: [put] }));
mkdirSync('dist', { recursive: true }); rmSync('dist/DeepSpaceSim.html', { force: true }); const size = {}, out = (name, t) => { writeFileSync(`dist/${name}`, t); size[name] = `${(t.length / 1e6).toFixed(1)} MB`; };
for (const [g, js] of await pages) out(`${g}.html`, readFileSync('src/index.html', 'utf8').replace('/*STYLE*/', () => css).replace('/*SCRIPT*/', () => js.replaceAll('</script', '<\\/script')));
out('index.html', readFileSync('src/games.html', 'utf8').replace('/*STYLE*/', () => css)); out('server.mjs', server); console.log(size);
