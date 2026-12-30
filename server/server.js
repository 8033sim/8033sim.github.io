// The game server: gives out the page and runs the matches. node server.mjs   PORT (8080), HOST (this computer only; 0.0.0.0 for everybody in the network)
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { networkInterfaces } from 'node:os';
import { accept } from './ws.js';
import { Rooms, ready } from './rooms.js';
const PORT = +(process.env.PORT ?? 8080), HOST = process.env.HOST ?? '127.0.0.1', own = (() => { try { return JSON.parse(readFileSync(new URL('./settings.json', import.meta.url))); } catch { return {}; } })(), MOST = +(own.games ?? process.env.GAMES ?? 6), PEOPLE = +(own.players ?? process.env.PLAYERS ?? 36);
await ready; const page = readFileSync(new URL('./DeepSpaceSim.html', import.meta.url)), packed = { br: brotliCompressSync(page, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }), gzip: gzipSync(page) }, tag = `"${page.length}-${Date.now().toString(36)}"`;
const rooms = new Rooms({ most: MOST, people: PEOPLE }), sockets = new Set();
const http = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0]; if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; } if (path === '/health') { const l = [...rooms.list.values()]; res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ games: l.length, players: l.reduce((n, r) => n + r.players.length, 0), most: PEOPLE, ...load })); return; } if (path !== '/') { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not here'); return; }
  const head = { 'content-type': 'text/html; charset=utf-8', etag: tag, 'cache-control': 'no-cache', vary: 'accept-encoding', 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' }; if (req.headers['if-none-match'] === tag) { res.writeHead(304, head).end(); return; }
  const how = ['br', 'gzip'].find(k => (req.headers['accept-encoding'] ?? '').includes(k)), body = how ? packed[how] : page; res.writeHead(200, { ...head, ...(how && { 'content-encoding': how }), 'content-length': body.length }).end(req.method === 'HEAD' ? undefined : body);
});
http.on('upgrade', (req, socket, head) => {
  if ((req.url ?? '').split('?')[0] !== '/play' || sockets.size >= MOST * 8) { socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n'); return; } const ws = accept(req, socket, head); if (!ws) return; sockets.add(ws); let me = null, count = 0, since = Date.now();
  const late = setTimeout(() => { if (!me) ws.close(); }, 10000);
  ws.onmessage = text => { if (Date.now() - since > 1000) { since = Date.now(); count = 0; } if (++count > 300) return ws.close(1008); let m; try { m = JSON.parse(text); } catch { return ws.close(1003); } if (!m || typeof m !== 'object') return; if (me) me.hear(m); else if (m.k === 'hello') me = rooms.enter(ws, m); };
  ws.onclose = () => { clearTimeout(late); sockets.delete(ws); me?.gone(); };
});
setInterval(() => { for (const w of sockets) { if (Date.now() - w.heard > 35000) w.close(); else w.ping(); } }, 10000);
// load: how busy the last 5 seconds were, and the longest time without an answer
let load = { busy: 0, longest_ms: 0 }, use = performance.eventLoopUtilization(), long = 0, seen = performance.now(); setInterval(() => { const u = performance.eventLoopUtilization(); load = { busy: +performance.eventLoopUtilization(u, use).utilization.toFixed(2), longest_ms: Math.round(long) }; use = u; long = 0; }, 5000);
const loop = () => { const n = performance.now(); long = Math.max(long, n - seen); seen = n; rooms.tick(n); setTimeout(loop, rooms.list.size ? 4 : 50); }; loop();
http.listen(PORT, HOST, () => { console.log(`Deep Space Sim: http://localhost:${PORT}`); if (HOST === '0.0.0.0') for (const n of Object.values(networkInterfaces()).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`For others in this network: http://${n.address}:${PORT}`); });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
