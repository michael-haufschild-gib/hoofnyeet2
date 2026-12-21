import { createHash } from 'node:crypto';
import { lstatSync, realpathSync } from 'node:fs';
import { readFile, realpath, lstat } from 'node:fs/promises';
import { join } from 'node:path';

/** Stable installed origin; the unprivileged renderer has no file URL access. */
export const sourceOrigin = 'fury://game';

const policy = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** No subframes, other windows or navigation destinations can submit a save. */
export function trustedFrame(event, contents) {
  if (
    !contents ||
    event.sender !== contents ||
    event.senderFrame !== contents.mainFrame
  )
    return false;
  return [sourceOrigin + '/', sourceOrigin + '/index.html'].includes(
    event.senderFrame?.url,
  );
}

function seek(header, bytes) {
  const parsed = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!parsed || (!parsed[1] && !parsed[2])) return null;
  const start = parsed[1]
    ? Number(parsed[1])
    : Math.max(0, bytes - Number(parsed[2]));
  const end =
    parsed[1] && parsed[2] ? Math.min(bytes - 1, Number(parsed[2])) : bytes - 1;
  if (start > end || start >= bytes) return null;
  return { start, end };
}

// A changed package must fail even when Chromium asks for only part of the file.
async function content(root, record) {
  const file = join(root, record.path);
  const stat = await lstat(file);
  if (
    !stat.isFile() ||
    stat.nlink !== 1 ||
    stat.size !== record.bytes ||
    (await realpath(file)) !== file
  )
    throw new Error('Unsafe packaged file.');
  const body = await readFile(file);
  if (createHash('sha256').update(body).digest('hex') !== record.digest)
    throw new Error('Damaged packaged file.');
  return body;
}

async function response(root, record, request) {
  const { bytes, type } = record;
  const range = request.headers.get('range');
  const part = range ? seek(range, bytes) : undefined;
  if (part === null)
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': 'bytes */' + bytes },
    });
  const headers = new Headers({
    'Content-Type': type,
    'Content-Length': String(part ? part.end - part.start + 1 : bytes),
    'Accept-Ranges': 'bytes',
    'Content-Security-Policy': policy,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control':
      record.path === '/index.html'
        ? 'no-cache'
        : 'public, max-age=31536000, immutable',
  });
  if (part)
    headers.set(
      'Content-Range',
      'bytes ' + part.start + '-' + part.end + '/' + bytes,
    );
  try {
    const data = await content(root, record);
    const body = part ? data.subarray(part.start, part.end + 1) : data;
    return new Response(request.method === 'HEAD' ? null : body, {
      status: part ? 206 : 200,
      headers,
    });
  } catch {
    return new Response(null, { status: 500 });
  }
}

// A failed module is sticky for this document. A second request may name
// the same immutable script, without changing any other packaged URL.
function retry(pages, url) {
  if (!url.startsWith(sourceOrigin + '/assets/')) return;
  const attempt =
    /^(\/assets\/[\w.-]+-[\w-]{8}\.js)\?retry=([1-9]\d{0,9})$/.exec(
      url.slice(sourceOrigin.length),
    );
  if (!attempt || Number(attempt[2]) > 0xffff_ffff) return;
  return pages.get(sourceOrigin + attempt[1]);
}

const playerTypes = new Map([
  ['css', 'text/css'],
  ['js', 'text/javascript'],
  ['wasm', 'application/wasm'],
]);

function canonical(item) {
  const { path, url, type, bytes, digest } = item;
  if (
    !Number.isSafeInteger(bytes) ||
    bytes < 0 ||
    !/^[a-f0-9]{64}$/.test(digest)
  )
    return false;
  const asset = /^\/assets\/[\w.-]+-[\w-]{8}\.(js|css|wasm)$/.exec(path);
  if (asset) return path === url && type === playerTypes.get(asset[1]);
  if (path === '/index.html') return path === url && type === 'text/html';
  if (path === '/favicon.svg') return path === url && type === 'image/svg+xml';
  if (
    !/^\/(?:arcade|art|audio|fonts)\/(?:[\w@-][\w@.-]*\/)*[\w@-][\w@.-]*$/.test(
      path,
    )
  )
    return false;
  if (
    !/^(?:(?:image|audio|font)\/[a-z0-9.+-]+|application\/json|text\/(?:vtt|plain))$/.test(
      type,
    )
  )
    return false;
  return url === path + '?v=' + digest.slice(0, 12);
}

function pagesFor(records) {
  const pages = new Map();
  const names = new Set();
  for (const item of records) {
    if (!canonical(item) || names.has(item.path.toLowerCase()))
      throw new Error('Invalid packaged URL.');
    names.add(item.path.toLowerCase());
    pages.set(sourceOrigin + item.url, item);
  }
  const index = pages.get(sourceOrigin + '/index.html');
  if (!index) throw new Error('Missing packaged index.');
  pages.set(sourceOrigin + '/', index);
  return pages;
}

/** Build an exact URL table once. Runtime requests never select a filesystem path. */
export function playerReply(root, records) {
  if (!lstatSync(root).isDirectory()) throw new Error('Unsafe packaged root.');
  const base = realpathSync(root);
  const pages = pagesFor(records);
  return (request) => {
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    const record = pages.get(request.url) ?? retry(pages, request.url);
    return record
      ? response(base, record, request)
      : new Response(null, { status: 404 });
  };
}
