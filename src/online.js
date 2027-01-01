// The line to the game server. It comes back by itself after a short loss, and the player keeps the robot.
import { GAME } from '#game/ui.js';
const SAVE = `8033-sim-${GAME.id}`, saved = () => { try { return JSON.parse(sessionStorage.getItem(SAVE)) ?? {}; } catch { return {}; } }, save = v => { try { v ? sessionStorage.setItem(SAVE, JSON.stringify(v)) : sessionStorage.removeItem(SAVE); } catch { /* no storage: a reload of the page then takes a new seat */ } };
// GitHub Pages only gives out the page. From there, playing together goes to this server
const FAR = 'wss://d1pez7q1n4239r.cloudfront.net/play';
export const address = ({ protocol, host, hostname }) => hostname.endsWith('.github.io') ? FAR : `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/play`;
/** Can this page reach a server? Not if it was opened as a file. */
export const canPlay = /^https?:$/.test(location.protocol);
export class Online {
  /** on: { room, go, s, lost, back, end(text) } */
  constructor(hello, on) { this.hello = hello; this.on = on; this.ping = 0; this.tries = 0; this.closed = false; this.room = null; this.token = saved().code === hello.code && hello.code ? saved().token : undefined; this.open(); this.timer = setInterval(() => this.say({ k: 'ping', t: Math.round(performance.now()) }), 2000); }
  open() {
    const ws = this.ws = new WebSocket(address(location));
    ws.onopen = () => { ws.send(JSON.stringify({ k: 'hello', ...this.hello, code: this.room?.code ?? this.hello.code, token: this.token })); this.tries = 0; this.say({ k: 'ping', t: Math.round(performance.now()) }); };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.k === 'pong') { const r = performance.now() - m.t; this.ping = this.ping ? this.ping + (r - this.ping) * 0.3 : r; return; } if (m.k === 'room') { const first = !this.room; this.room = m; this.token = m.token; save({ code: m.code, token: m.token }); if (!first && this.away) this.on.back(); this.away = false; } if (m.k === 'err' && m.out) return this.end(m.text); this.on[m.k]?.(m); };
    ws.onclose = () => { if (this.closed || this.ws !== ws) return; if (++this.tries > 12) return this.end(this.room ? 'The connection to the game is lost' : 'The game server does not answer'); if (this.room && !this.away) { this.away = true; this.on.lost(); } setTimeout(() => { if (!this.closed) this.open(); }, Math.min(3000, 300 * this.tries)); };
  }
  say(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  leave() { this.say({ k: 'leave' }); this.end(); }
  end(text) { if (this.closed) return; this.closed = true; clearInterval(this.timer); save(null); this.ws.close(); this.on.end(text); }
}
