import { lookup } from 'node:dns/promises';
import { Buffer } from 'node:buffer';
import { request } from 'node:https';
import ipaddr from 'ipaddr.js';
import { edgePinnedRequest } from './d-edge-https.mjs';

export function publicAddress(address) {
  try { const parsed = ipaddr.process(address); return parsed.range() === 'unicast'; } catch { return false; }
}
export function parsePublicUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')
    || !url.hostname.includes('.') || url.hostname.endsWith('.local') || url.hostname.endsWith('.localhost')
    || url.hostname.endsWith('.') || url.hash) throw new Error('UNSAFE_URL');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(host) && !publicAddress(host)) throw new Error('UNSAFE_URL');
  return url;
}
/** DNS is checked once and the TLS socket is pinned to a checked IP. Host/SNI stay original. */
export async function fetchPublicResource(value, { resolve = lookup, transport = pinnedRequest, maxBytes = 4 * 1024 * 1024, redirects = 3 } = {}) {
  let url = parsePublicUrl(value);
  for (let hop = 0; hop <= redirects; hop++) {
    const addresses = await resolve(url.hostname, { all: true, verbatim: true });
    if (!addresses.length || addresses.some((a) => !publicAddress(a.address))) throw new Error('UNSAFE_ADDRESS');
    const response = await transport(url, addresses.find((a) => a.family === 4) ?? addresses[0], maxBytes);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (!response.headers.location || hop === redirects) throw new Error('TOO_MANY_REDIRECTS');
      url = parsePublicUrl(new URL(response.headers.location, url).href); continue;
    }
    if (response.status < 200 || response.status >= 300) throw new Error('RESOURCE_UNAVAILABLE');
    return { ...response, url: url.href };
  }
  throw new Error('TOO_MANY_REDIRECTS');
}
export function pinnedRequest(url, address, maxBytes, requester = request) {
  if (globalThis.Deno?.connect && requester === request) return edgePinnedRequest(url, address, maxBytes);
  return new Promise((resolve, reject) => {
    let timer;
    const req = requester(url, {
      // Edge's Node compatibility does not implement a custom lookup callback.
      // Connect directly to the checked IP, preserving SNI/certificate and Host.
      hostname: address.address,
      method: 'GET', agent: false, servername: url.hostname, rejectUnauthorized: true,
      headers: { Host: url.host, Accept: 'text/html,image/jpeg,image/png', 'Accept-Encoding': 'identity', 'User-Agent': 'Dressipe/1.0 image-import' },
    }, (res) => {
      const chunks = []; let size = 0;
      if (Number(res.headers['content-length'] || 0) > maxBytes || (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity')) { res.destroy(); req.destroy(new Error('RESOURCE_TOO_LARGE')); return; }
      res.on('data', (chunk) => { size += chunk.length; if (size > maxBytes) req.destroy(new Error('RESOURCE_TOO_LARGE')); else chunks.push(chunk); });
      res.on('end', () => { clearTimeout(timer); resolve({ status: res.statusCode, headers: res.headers, bytes: Buffer.concat(chunks) }); });
      res.on('error', reject);
    });
    timer = setTimeout(() => req.destroy(new Error('RESOURCE_TIMEOUT')), 10000);
    req.on('error', (e) => { clearTimeout(timer); reject(e); }); req.end();
  });
}
export function imageType(bytes) {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  throw new Error('INVALID_IMAGE');
}
function decodeEntities(value) {
  return value.replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}
export function ogImage(html, base) {
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = Object.fromEntries([...tag[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4]]));
    if (/^(og:image|og:image:secure_url|twitter:image)$/i.test(attrs.property ?? attrs.name ?? '') && attrs.content) return new URL(decodeEntities(attrs.content), base).href;
  }
  throw new Error('NO_IMAGE');
}
export async function importImage(url, fetcher = fetchPublicResource) {
  const resource = await fetcher(url);
  const type = (resource.headers['content-type'] ?? '').split(';')[0].trim();
  if (['image/jpeg', 'image/png'].includes(type)) {
    if (imageType(resource.bytes) !== type) throw new Error('INVALID_IMAGE');
    return { bytes: resource.bytes, mimeType: type };
  }
  if (type !== 'text/html') throw new Error('NO_IMAGE');
  const target = ogImage(resource.bytes.toString('utf8'), resource.url);
  const image = await fetcher(target);
  const mimeType = imageType(image.bytes);
  if (!(image.headers['content-type'] ?? '').startsWith(mimeType)) throw new Error('INVALID_IMAGE');
  return { bytes: image.bytes, mimeType };
}
