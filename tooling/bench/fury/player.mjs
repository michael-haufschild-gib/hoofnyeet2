import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { once } from 'node:events';
import { build } from 'vite';
import { furyProfilePlugin } from './instrument.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};
const ZIP = new Set(['.js', '.css', '.html', '.json', '.svg', '.wasm']);

function inventoryOf(outDir, files) {
  const inventory = [];
  for (const entry of globSync('**/*', { cwd: outDir, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const disk = resolve(entry.parentPath, entry.name);
    const name = disk.slice(outDir.length).replaceAll('\\', '/');
    const raw = readFileSync(disk);
    const zip = ZIP.has(extname(name));
    const data = zip ? gzipSync(raw) : raw;
    const tag = '"' + createHash('sha256').update(data).digest('hex') + '"';
    files?.set(name, { data, zip, tag });
    inventory.push({ name, bytes: raw.byteLength, wire: data.byteLength });
  }
  return inventory.sort((a, b) => a.name.localeCompare(b.name));
}

/** Measure the untouched release and the private instrumented player independently. */
export async function profilePlayer(dir) {
  const shipping = resolve(dir, 'shipping');
  await build({
    logLevel: 'error',
    build: { outDir: shipping, emptyOutDir: true },
  });
  const inventory = inventoryOf(shipping);
  const outDir = resolve(dir, 'player');
  await build({
    logLevel: 'error',
    plugins: [furyProfilePlugin()],
    build: { outDir, emptyOutDir: true },
  });
  const files = new Map();
  const privateFiles = inventoryOf(outDir, files);
  return { files, inventory, privateFiles };
}

function respond(files, request, response) {
  const url = new URL(request.url, 'http://localhost');
  const path =
    url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const entry = files.get(path);
  if (!entry) {
    response.writeHead(404);
    response.end();
    return;
  }
  const { zip, data, tag } = entry;
  if (request.headers['if-none-match'] === tag) {
    response.writeHead(304, { ETag: tag });
    response.end();
    return;
  }
  const cacheable = path.startsWith('/assets/') || url.search.length > 1;
  response.writeHead(200, {
    'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
    'Content-Length': data.byteLength,
    ETag: tag,
    'Cache-Control': cacheable
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
    ...(zip ? { 'Content-Encoding': 'gzip' } : {}),
  });
  response.end(data);
}

/** Serve the private build on a free loopback test port. No developer server is used or stopped. */
export async function serveProfile(files) {
  for (let port = 4300; port < 4400; port++) {
    const server = createServer((req, res) => respond(files, req, res));
    try {
      server.listen(port, '127.0.0.1');
      await once(server, 'listening');
      return {
        url: 'http://127.0.0.1:' + port + '/',
        close: () => server.close(),
      };
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  throw new Error('All local browser test ports are in use');
}
