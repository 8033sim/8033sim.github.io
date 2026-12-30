// A small WebSocket server (RFC 6455): text messages only, nothing to install.
import { createHash } from 'node:crypto';
export function accept(req, socket, head, max = 4096) {
  const key = req.headers['sec-websocket-key']; if (!/websocket/i.test(req.headers.upgrade ?? '') || !key || req.headers['sec-websocket-version'] !== '13') { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return null; }
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`); socket.setNoDelay(true); socket.setTimeout(0);
  const ws = { open: true, heard: Date.now(), onmessage: null, onclose: null, get waiting() { return socket.writableLength; }, send: t => frame(1, Buffer.from(t)), ping: () => frame(9, Buffer.alloc(0)), close: (code = 1000) => { const b = Buffer.alloc(2); b.writeUInt16BE(code); frame(8, b); done(); socket.end(); setTimeout(() => socket.destroy(), 2000).unref(); } };
  const frame = (op, data) => { if (!ws.open || socket.destroyed) return; const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })(); socket.write(Buffer.concat([h, data])); };
  const done = () => { if (ws.open) { ws.open = false; ws.onclose?.(); } };
  let rest = Buffer.alloc(0), parts = [], size = 0;
  const data = d => {
    if (!ws.open) return; ws.heard = Date.now(); rest = rest.length ? Buffer.concat([rest, d]) : d;
    while (ws.open && rest.length >= 2) {
      const fin = rest[0] & 0x80, op = rest[0] & 15; let n = rest[1] & 127, at = 2; if (!(rest[1] & 0x80) || rest[0] & 0x70) return ws.close(1002);
      if (n === 126) { if (rest.length < 4) return; n = rest.readUInt16BE(2); at = 4; } else if (n === 127) return ws.close(1009); if (n > max) return ws.close(1009);
      if (rest.length < at + 4 + n) return; const mask = rest.subarray(at, at + 4), body = Buffer.from(rest.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) body[i] ^= mask[i & 3]; rest = rest.subarray(at + 4 + n);
      if (op === 8) return ws.close(1000); if (op === 9) { frame(10, body); continue; } if (op === 10) continue; if (op > 1) return ws.close(1003);
      parts.push(body); size += n; if (size > max) return ws.close(1009); if (fin) { const text = Buffer.concat(parts).toString('utf8'); parts = []; size = 0; ws.onmessage?.(text); }
    }
  };
  socket.on('data', data); socket.on('close', done); socket.on('error', () => { done(); socket.destroy(); }); if (head?.length) setImmediate(data, head); return ws;
}
