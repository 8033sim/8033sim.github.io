// The game server: gives out the page and runs the matches. node server.mjs   PORT (8080), HOST (this computer only; 0.0.0.0 for everybody in the network)
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { networkInterfaces } from 'node:os';
import { accept } from './ws.js';
import * as G2019 from '#rooms/2019';
import * as G2023 from '#rooms/2023';
const PLAYS = [G2019, G2023].filter(g => g.Rooms); // build.mjs puts in the rooms of each game, with the rules of that game
const PORT = +(process.env.PORT ?? 8080), HOST = process.env.HOST ?? '127.0.0.1', own = (() => { try { return JSON.parse(readFileSync(new URL('./settings.json', import.meta.url))); } catch { return {}; } })(), MOST = +(own.games ?? process.env.GAMES ?? 6), PEOPLE = +(own.players ?? process.env.PLAYERS ?? 36);
await Promise.all(PLAYS.map(g => g.ready));
/** A page, packed once at the start. */
const load1 = name => { const page = readFileSync(new URL(`./${name}.html`, import.meta.url)); return { page, br: brotliCompressSync(page, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }), gzip: gzipSync(page), tag: `"${page.length}-${Date.now().toString(36)}"` }; };
const pages = { '/': load1('index'), ...Object.fromEntries(PLAYS.map(g => [`/${g.GAME.id}/`, load1(g.GAME.id)])) };
const games = {}, sockets = new Set(); for (const g of PLAYS) games[g.GAME.id] = new g.Rooms({ most: MOST, people: PEOPLE, others: () => Object.values(games).filter(r => r !== games[g.GAME.id]) });
const every = () => Object.values(games), sum = f => every().reduce((n, r) => n + f(r), 0), FIRST = PLAYS[0].GAME.id;
/** A new player. Somebody with the code of a room of the other game gets told where it is. */
const enter = (ws, m) => {
  const id = Object.hasOwn(games, m.game) ? m.game : FIRST, code = String(m.code ?? '').toUpperCase().trim(), other = code && !games[id].list.has(code) && PLAYS.find(g => games[g.GAME.id].list.has(code)); if (!other) return games[id].enter(ws, m);
  ws.send(JSON.stringify({ k: 'err', text: `Room ${code} plays ${other.GAME.id} ${other.GAME.name}. Choose that game first`, out: true })); return null;
};
const http = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0]; if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; } if (path === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ games: sum(r => r.list.size), players: sum(r => r.players), most: PEOPLE, ...load })); return; } if (pages[path + '/']) { res.writeHead(301, { location: path + '/' }).end(); return; } const own = Object.hasOwn(pages, path) && pages[path]; if (!own) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not here'); return; }
  const head = { 'content-type': 'text/html; charset=utf-8', etag: own.tag, 'cache-control': 'no-cache', vary: 'accept-encoding', 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' }; if (req.headers['if-none-match'] === own.tag) { res.writeHead(304, head).end(); return; }
  const how = ['br', 'gzip'].find(k => (req.headers['accept-encoding'] ?? '').includes(k)), body = how ? own[how] : own.page; res.writeHead(200, { ...head, ...(how && { 'content-encoding': how }), 'content-length': body.length }).end(req.method === 'HEAD' ? undefined : body);
});
http.on('upgrade', (req, socket, head) => {
  if ((req.url ?? '').split('?')[0] !== '/play' || sockets.size >= MOST * 8) { socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n'); return; } const ws = accept(req, socket, head); if (!ws) return; sockets.add(ws); let me = null, count = 0, since = Date.now();
  const late = setTimeout(() => { if (!me) ws.close(); }, 10000);
  ws.onmessage = text => { if (Date.now() - since > 1000) { since = Date.now(); count = 0; } if (++count > 300) return ws.close(1008); let m; try { m = JSON.parse(text); } catch { return ws.close(1003); } if (!m || typeof m !== 'object') return; if (me) me.hear(m); else if (m.k === 'hello') me = enter(ws, m); };
  ws.onclose = () => { clearTimeout(late); sockets.delete(ws); me?.gone(); };
});
setInterval(() => { for (const w of sockets) { if (Date.now() - w.heard > 35000) w.close(); else w.ping(); } }, 10000);
// load: how busy the last 5 seconds were, and the longest time without an answer
let load = { busy: 0, longest_ms: 0 }, use = performance.eventLoopUtilization(), long = 0, seen = performance.now(); setInterval(() => { const u = performance.eventLoopUtilization(); load = { busy: +performance.eventLoopUtilization(u, use).utilization.toFixed(2), longest_ms: Math.round(long) }; use = u; long = 0; }, 5000);
const loop = () => { const n = performance.now(); long = Math.max(long, n - seen); seen = n; for (const r of every()) r.tick(n); setTimeout(loop, sum(r => r.list.size) ? 4 : 50); }; loop();
http.listen(PORT, HOST, () => { console.log(`8033 SIM: http://localhost:${PORT}`); if (HOST === '0.0.0.0') for (const n of Object.values(networkInterfaces()).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`For others in this network: http://${n.address}:${PORT}`); });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
