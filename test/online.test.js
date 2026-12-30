import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.location ??= new URL('http://localhost:8123/'); const { address } = await import('../src/online.js');
test('the page finds its game server', () => {
  assert.equal(address(new URL('http://localhost:8123/')), 'ws://localhost:8123/play');
  assert.equal(address(new URL('https://example.cloudfront.net/#ABCD')), 'wss://example.cloudfront.net/play');
  assert.match(address(new URL('https://8033sim.github.io/#ABCD')), /^wss:\/\/.+\.cloudfront\.net\/play$/);
  assert.match(address(new URL('https://8033sim.github.io/8033-SIM/')), /^wss:\/\/.+\.cloudfront\.net\/play$/);
});
