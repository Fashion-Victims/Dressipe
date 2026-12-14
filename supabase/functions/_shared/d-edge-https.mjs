import { Buffer } from 'node:buffer';

const HEADER_LIMIT = 32768;
// Small, bounded HTTP/1.1 reader for the Edge TLS socket. No redirects here:
// d-safe-url checks every new destination before opening another connection.
export function decodeHttpResponse(wire, maxBytes) {
  const end = wire.indexOf('\r\n\r\n');
  if (end < 0 || end > HEADER_LIMIT) throw new Error('INVALID_HTTP_HEADERS');
  const lines = wire.subarray(0, end).toString('latin1').split('\r\n');
  const status = /^HTTP\/1\.[01] ([2-5]\d\d)(?: |$)/.exec(lines.shift());
  if (!status) throw new Error('INVALID_HTTP_STATUS');
  const headers = {};
  for (const line of lines) {
    const match = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[ \t]*([^\r\n]*)$/.exec(line);
    if (!match) throw new Error('INVALID_HTTP_HEADERS');
    const key = match[1].toLowerCase();
    if (['content-length', 'transfer-encoding', 'content-encoding', 'content-type', 'location'].includes(key) && key in headers) throw new Error('AMBIGUOUS_HTTP_HEADERS');
    headers[key] = match[2].trim();
  }
  if (headers['content-encoding'] && headers['content-encoding'].toLowerCase() !== 'identity') throw new Error('UNSUPPORTED_ENCODING');
  let bytes = wire.subarray(end + 4);
  const length = headers['content-length'];
  const transfer = headers['transfer-encoding'];
  if (transfer) {
    if (transfer.toLowerCase() !== 'chunked' || length !== undefined) throw new Error('AMBIGUOUS_HTTP_BODY');
    const chunks = []; let offset = 0; let total = 0;
    while (true) {
      const lineEnd = bytes.indexOf('\r\n', offset);
      if (lineEnd < 0 || lineEnd - offset > 1024) throw new Error('INVALID_HTTP_CHUNK');
      const line = bytes.subarray(offset, lineEnd).toString('ascii');
      if (!/^[\da-f]+(?:;[^\r\n]*)?$/i.test(line)) throw new Error('INVALID_HTTP_CHUNK');
      const size = Number.parseInt(line.split(';')[0], 16); offset = lineEnd + 2;
      if (!Number.isSafeInteger(size) || total + size > maxBytes) throw new Error('RESOURCE_TOO_LARGE');
      if (size === 0) {
        // Trailers cannot replace response headers. Reject partial/extra framing.
        const trailers = bytes.subarray(offset);
        if (trailers.length > 8192 || !(trailers.equals(Buffer.from('\r\n')) || trailers.toString('latin1').endsWith('\r\n\r\n'))) throw new Error('INVALID_HTTP_TRAILERS');
        break;
      }
      if (offset + size + 2 > bytes.length || bytes.subarray(offset + size, offset + size + 2).toString() !== '\r\n') throw new Error('TRUNCATED_HTTP_BODY');
      chunks.push(bytes.subarray(offset, offset + size)); total += size; offset += size + 2;
    }
    bytes = Buffer.concat(chunks, total);
  } else if (length !== undefined && (!/^\d+$/.test(length) || Number(length) !== bytes.length)) throw new Error('TRUNCATED_HTTP_BODY');
  if (bytes.length > maxBytes) throw new Error('RESOURCE_TOO_LARGE');
  return { status: Number(status[1]), headers, bytes };
}

export async function edgePinnedRequest(url, address, maxBytes, runtime = globalThis.Deno) {
  let connection; let expired = false; let timer;
  const close = () => { try { connection?.close(); } catch { /* Already closed or upgraded. */ } };
  const operation = (async () => {
    try {
      // TCP uses only the validated IP. TLS verifies the original DNS hostname.
      connection = await runtime.connect({ hostname: address.address, port: 443 });
      if (expired) throw new Error('RESOURCE_TIMEOUT');
      connection = await runtime.startTls(connection, { hostname: url.hostname, alpnProtocols: ['http/1.1'] });
      if (expired) throw new Error('RESOURCE_TIMEOUT');
      const request = Buffer.from(`GET ${url.pathname}${url.search} HTTP/1.1\r\nHost: ${url.host}\r\nConnection: close\r\nAccept: text/html,image/jpeg,image/png\r\nAccept-Encoding: identity\r\nUser-Agent: Dressipe/1.0 image-import\r\n\r\n`);
      let written = 0;
      while (written < request.length) {
        const count = await connection.write(request.subarray(written));
        if (!count) throw new Error('HTTP_WRITE_FAILED');
        written += count;
      }
      const chunks = []; const buffer = new Uint8Array(16384); let size = 0;
      while (true) {
        const count = await connection.read(buffer);
        if (count === null) break;
        size += count;
        // Includes bounded header/chunk overhead; never buffer an unbounded body.
        if (size > maxBytes + 65536) throw new Error('RESOURCE_TOO_LARGE');
        chunks.push(Buffer.from(buffer.subarray(0, count)));
      }
      return decodeHttpResponse(Buffer.concat(chunks, size), maxBytes);
    } finally { close(); }
  })();
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { expired = true; close(); reject(new Error('RESOURCE_TIMEOUT')); }, 10000);
  });
  try { return await Promise.race([operation, timeout]); }
  finally { clearTimeout(timer); }
}
