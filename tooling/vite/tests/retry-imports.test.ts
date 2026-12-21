import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { retryImports } from '../retry-imports';

void test('a built player retries a rejected script twice, then keeps its winning module separate from a healthy sibling', async (t) => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'kiln-imports-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // Throwing during evaluation gives Node the same persistent failed record
  // that WebKit and Blink retain for an interrupted network request.
  await writeFile(
    join(root, 'main.js'),
    'globalThis.title = () => import("./menu.js");',
  );
  await writeFile(
    join(root, 'menu.js'),
    'export const play = () => import("./play.js"); export const book=()=>import("./book.js");',
  );
  await writeFile(
    join(root, 'play.js'),
    'if (!import.meta.url.endsWith("?retry=2")) throw new TypeError("offline"); export const path=import.meta.url;',
  );
  await writeFile(join(root, 'book.js'), 'export const path=import.meta.url;');
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [retryImports()],
    build: {
      modulePreload: false,
      rolldownOptions: {
        input: join(root, 'main.js'),
        output: { entryFileNames: 'entry.mjs', chunkFileNames: '[name].mjs' },
      },
    },
  });
  const moduleUrl = (name: string) =>
    pathToFileURL(join(root, 'dist', name + '.mjs')).href;
  const page = new EventTarget();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    value: page,
    configurable: true,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  const { play, book } = await import(moduleUrl('menu'));
  await assert.rejects(play(), { name: 'TypeError', message: 'offline' });
  await assert.rejects(play(), { name: 'ChunkLoadError' });
  const success = await play();
  assert.equal(success.path, moduleUrl('play') + '?retry=2');
  assert.equal(await play(), success);
  assert.equal((await book()).path, moduleUrl('book'));
});
