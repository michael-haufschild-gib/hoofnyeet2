import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

// Published registry SRI, including the native dispatchers. No install scripts in a release build.
const pins = new Map([
  [
    'steamworks-ffi-node',
    {
      version: '0.12.0',
      digest:
        'bQs4fRMbFlYYgCkOAd9uu/vOluetBa1UM5H5Wv7ms2U5Fln8rZIAr3184H3QuIVb4xFZvXSDcxQHskLU7Nz1qA==',
    },
  ],
  [
    'koffi',
    {
      version: '3.5.0',
      digest:
        '1csUJlk/M0evwpzrppEldrjExoNW+MHDOIfiunvNaWNL6bi9TlQxE/eUjKDSfKrW8Wy3QHjILd+1hYLh1dM5Lw==',
    },
  ],
  [
    '@koromix/koffi-darwin-arm64',
    {
      version: '3.5.0',
      digest:
        'EGWvbal8+RnOKZeHSI1QNlTq6Ce+H0CTwKalN2Up7WmM+GkjQZMXc9nR7Ozj2cezgYko7Q5uP+FZD1XkE8e41w==',
    },
  ],
  [
    '@koromix/koffi-darwin-x64',
    {
      version: '3.5.0',
      digest:
        'Fni2JGhIkzg5Zd9+R18fMeoSxDn70JxIPebv+F+TiWitPg8k/aF4POH0XO1GCjOdc9IVkulcP+s9fpiH8Is1yQ==',
    },
  ],
  [
    '@koromix/koffi-win32-x64',
    {
      version: '3.5.0',
      digest:
        'eiQ6mC8nEPL9VzEk6PgvglH4CV/vEl0eSvkwGFg2XCTQeZ/9FpQBm5dB0kzCiiIfhfVdRrU4oHwi/AJRKHOUcg==',
    },
  ],
]);

function archive(folder, name) {
  const { version, digest } = pins.get(name);
  const file = join(
    folder,
    name.replace(/^@/, '').replace('/', '-') + '-' + version + '.tgz',
  );
  const stat = lstatSync(file);
  assert.ok(
    stat.isFile() && stat.nlink === 1 && stat.size <= 12 * 1024 * 1024,
    'Expected a private registry archive.',
  );
  const data = readFileSync(file);
  assert.equal(
    createHash('sha512').update(data).digest('base64'),
    digest,
    'Wrong dependency archive ' + name,
  );
  return gunzipSync(data, { maxOutputLength: 36 * 1024 * 1024 });
}

// Only reads the exact archives above. Match a member in memory before writing a file.
function unpack(bytes) {
  const files = new Map();
  for (let at = 0; at < bytes.length && bytes[at];) {
    const name = bytes.subarray(at, at + 100);
    const end = name.indexOf(0);
    const path = name.toString('utf8', 0, end < 0 ? name.length : end);
    const size = Number.parseInt(
      bytes.toString('ascii', at + 124, at + 136),
      8,
    );
    assert.ok(
      path.startsWith('package/') &&
        bytes[at + 156] === 48 &&
        size >= 0 &&
        at + 512 + size <= bytes.length,
      'Unexpected npm member',
    );
    const key = path.slice(8);
    assert.ok(!files.has(key), 'Repeated dependency file');
    files.set(key, bytes.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

function put(files, folder, name, select) {
  const source = unpack(archive(folder, name));
  const manifest = JSON.parse(source.get('package.json'));
  assert.equal(manifest.name, name);
  assert.equal(manifest.version, pins.get(name).version);
  assert.equal(manifest.license, 'MIT');
  const prefix = 'app/steam/node_modules/' + name + '/';
  for (const path of select(source)) {
    const body = source.get(path);
    assert.ok(
      body?.length && !files.has(prefix + path),
      'Missing or duplicated dependency ' + path,
    );
    files.set(prefix + path, body);
  }
}

function platforms(target) {
  if (target === 'win32-x64') return [target];
  assert.equal(
    target,
    'darwin-universal',
    'Steam on macOS requires a universal build.',
  );
  return ['darwin-x64', 'darwin-arm64'];
}

/** Copy the pinned runtime only. Keep the licenses, exclude installers, sources, maps and other CPUs. */
export function storeModules(target, folder) {
  assert.ok(
    isAbsolute(folder) && lstatSync(folder).isDirectory(),
    'Use an absolute dependency directory.',
  );
  const files = new Map();
  const cpus = platforms(target);
  put(files, folder, 'steamworks-ffi-node', (source) => [
    'package.json',
    'LICENSE',
    ...[...source.keys()].filter((p) =>
      /^dist\/(?:[\w-]+\/)*[\w-]+\.js$/.test(p),
    ),
    ...cpus.map((cpu) => 'prebuilds/' + cpu + '/steam-overlay.node'),
  ]);
  put(files, folder, 'koffi', () => [
    'package.json',
    'LICENSE.txt',
    'index.cjs',
    'src/koffi/index.cjs',
    'src/koffi/src/static.cjs',
  ]);
  for (const cpu of cpus)
    put(files, folder, '@koromix/koffi-' + cpu, () => [
      'package.json',
      'index.js',
      cpu.replace('-', '_') + '/koffi.node',
    ]);
  return files;
}
