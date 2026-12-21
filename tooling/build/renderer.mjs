import assert from 'node:assert/strict';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { join, extname } from 'node:path';
import { digest } from '../portable/identity.mjs';
import { compareText, relativeModule } from '../portable/source.mjs';
import { mediaVersions } from '../vite/media-version.ts';
import { playerDebugNames } from './check-dist.mjs';

const types = new Map(
  Object.entries({
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.wasm': 'application/wasm',
    '.mp3': 'audio/mpeg',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.woff2': 'font/woff2',
    '.json': 'application/json',
    '.txt': 'text/plain',
    '.vtt': 'text/vtt',
  }),
);

/** The browser and installed players serve the same media and executable types. */
export function playerContentType(path) {
  const type = types.get(extname(path));
  assert.ok(type, 'Unmapped player MIME ' + path);
  return type;
}

function publicPaths(root) {
  assert.ok(lstatSync(root).isDirectory(), 'Unsafe public root');
  const files = [];
  for (const entry of readdirSync(root, {
    recursive: true,
    withFileTypes: true,
  })) {
    const file = join(entry.parentPath, entry.name);
    if (entry.isDirectory()) continue;
    const name = relativeModule(root, file);
    assert.ok(entry.isFile(), 'Invalid public source ' + name);
    assert.ok(
      name === 'favicon.svg' || /^(arcade|art|audio|fonts)\//.test(name),
      'Unmapped public source ' + name,
    );
    files.push(name);
  }
  return files.sort(compareText);
}

/** Materialize Vite's one in-memory output with the same public media URLs as web. */
export function rendererFiles(root, output, target) {
  const files = new Map();
  const records = [];
  const paths = publicPaths(root);
  const versions = mediaVersions(root);
  function add(name, source) {
    const path = '/' + name;
    const type = playerContentType(path);
    const key = 'app/player' + path;
    assert.ok(!files.has(key), 'Duplicate player file ' + name);
    const bytes = Buffer.from(source);
    assert.equal(playerDebugNames(bytes).length, 0, 'Debug handle in ' + name);
    const hash = digest(bytes);
    const url = versions[path] ?? path;
    if (url !== path)
      assert.equal(
        url,
        path + '?v=' + hash.slice(0, 12),
        'Public media changed during assembly',
      );
    files.set(key, bytes);
    records.push({ path, url, type, bytes: bytes.byteLength, digest: hash });
  }
  for (const file of output) {
    assert.ok(
      /^(index\.html|assets\/[\w.-]+-[\w-]{8}\.(js|css|wasm))$/.test(
        file.fileName,
      ),
      'Invalid Vite path ' + file.fileName,
    );
    add(file.fileName, file.type === 'chunk' ? file.code : file.source);
  }
  if (target === 'mobile')
    add(
      'unavailable.html',
      readFileSync(
        join(import.meta.dirname, '../../apps/mobile/unavailable.html'),
      ),
    );
  for (const path of paths) add(path, readFileSync(join(root, path)));
  records.sort((a, b) => compareText(a.path, b.path));
  return { files, records };
}

function mountPath(url) {
  assert.match(url, /^(?:\.\/)?[\w-]/, 'Expected a relative game file');
  return '/' + url.replace(/^\.\//, '');
}

/** Confirm that the shell names a real entry and the build carries exactly one physics runtime. */
export function checkApplication(files, records, sdk) {
  const html = files.get('app/player/index.html').toString('utf8');
  const urls = new Set(records.map((item) => item.url));
  assert.match(
    html,
    sdk
      ? /<script type="module" crossorigin src="\.\/assets\//
      : /<script type="module" crossorigin src="\/assets\//,
  );
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (sdk && url === sdk) continue;
    const path = sdk ? mountPath(url) : url;
    assert.ok(urls.has(path), 'Unknown HTML request ' + url);
  }
  assert.equal(
    records.filter((item) => item.type === 'application/wasm').length,
    1,
    'Expected a single physics module',
  );
}
