import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeHttpResponse, edgePinnedRequest } from '../../supabase/functions/_shared/d-edge-https.mjs';

const wire = text => Buffer.from(text, 'latin1');
test('Edge HTTP reader handles bounded content-length, close and chunked responses', () => {
  for (const text of [
    'HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nhello',
    'HTTP/1.0 200 OK\r\n\r\nhello',
    'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nhe\r\n3;test=yes\r\nllo\r\n0\r\n\r\n',
  ]) assert.equal(decodeHttpResponse(wire(text), 5).bytes.toString(), 'hello');
  const redirect = decodeHttpResponse(wire('HTTP/1.1 302 Found\r\nLocation: /photo\r\nContent-Length: 0\r\n\r\n'), 5);
  assert.equal(redirect.status, 302); assert.equal(redirect.headers.location, '/photo');
});
test('Edge HTTP reader rejects oversized, compressed, ambiguous and truncated responses', () => {
  for (const text of [
    'HTTP/1.1 200 OK\r\nContent-Length: 6\r\n\r\nabcdef',
    'HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nabc',
    'HTTP/1.1 200 OK\r\nContent-Length: 1\r\nContent-Length: 2\r\n\r\na',
    'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nContent-Length: 5\r\n\r\n0\r\n\r\n',
    'HTTP/1.1 200 OK\r\nContent-Encoding: gzip\r\n\r\nabc',
    'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n6\r\nabcdef\r\n0\r\n\r\n',
    'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nabc',
    'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n',
    'HTTP/1.1 200 OK\r\nX-Long: ' + 'x'.repeat(32768) + '\r\n\r\n',
  ]) assert.throws(() => decodeHttpResponse(wire(text), 5));
});
test('Edge socket pins TCP, verifies TLS hostname, handles partial writes and closes', async () => {
  const url = new URL('https://images.example.com/photo?size=small');
  const incoming = wire('HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nhello');
  let closed = 0; let offset = 0; const written = [];
  const tcp = { close() { closed++; } };
  const tls = {
    async write(bytes) { const n = Math.min(7, bytes.length); written.push(Buffer.from(bytes.subarray(0, n))); return n; },
    async read(bytes) { if (offset >= incoming.length) return null; const n = Math.min(3, incoming.length - offset); bytes.set(incoming.subarray(offset, offset + n)); offset += n; return n; },
    close() { closed++; },
  };
  const runtime = {
    async connect(options) { assert.deepEqual(options, { hostname: '8.8.8.8', port: 443 }); return tcp; },
    async startTls(connection, options) { assert.equal(connection, tcp); assert.deepEqual(options, { hostname: url.hostname, alpnProtocols: ['http/1.1'] }); return tls; },
  };
  const response = await edgePinnedRequest(url, { address: '8.8.8.8', family: 4 }, 5, runtime);
  assert.equal(response.bytes.toString(), 'hello'); assert.equal(closed, 1);
  assert.match(Buffer.concat(written).toString(), /^GET \/photo\?size=small HTTP\/1.1\r\nHost: images.example.com\r\n/);
});
test('Edge TLS certificate rejection closes TCP and never retries insecurely', async () => {
  let closed = false;
  await assert.rejects(() => edgePinnedRequest(new URL('https://images.example.com'), { address: '8.8.8.8' }, 5, {
    async connect() { return { close() { closed = true; } }; },
    async startTls() { throw new Error('Certificate name mismatch'); },
  }), /Certificate name mismatch/);
  assert.equal(closed, true);
});
