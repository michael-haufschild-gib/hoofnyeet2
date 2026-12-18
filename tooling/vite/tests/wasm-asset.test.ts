import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { wasmAsset } from '../wasm-asset';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const PACKAGE = '@dimforge/rapier2d-deterministic-compat';
const LOADER = realpathSync(
  join(ROOT, 'packages/physics/node_modules', PACKAGE, 'dist/rapier.mjs'),
);
const WASM = join(dirname(LOADER), 'rapier_wasm2d_bg.wasm');
const source = await readFile(LOADER, 'utf8');
const plugin = wasmAsset();

/** The plugin's transform of the real loader, or a failure if it declines. */
async function transformed(id = LOADER): Promise<string> {
  const result = await plugin.transform(source, id);
  if (result === undefined) throw new Error(`the plugin skipped ${id}`);
  return result.code;
}

/** sha256 of bytes, hex. */
function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** A Response carrying bytes as served WebAssembly. */
function served(bytes: Uint8Array): Response {
  return new Response(Uint8Array.from(bytes), {
    headers: { 'Content-Type': 'application/wasm' },
  });
}

/** What a loaded fixture copy of the transformed loader exposes. */
interface Rapier {
  init(): Promise<void>;
  version(): string;
}

/** The module namespace of one fixture copy, or a failure if it lacks init or version. */
function asRapier(module: unknown): Rapier {
  const init: unknown = Reflect.get(Object(module), 'init');
  const version: unknown = Reflect.get(Object(module), 'version');
  if (typeof init !== 'function' || typeof version !== 'function')
    throw new Error('the fixture exports no init and version');
  return {
    init: () => Promise.resolve(Reflect.apply(init, module, [])),
    version: () => String(Reflect.apply(version, module, [])),
  };
}

const fixtureDir = await mkdtemp(join(tmpdir(), 'kiln-wasm-asset-'));
const fixture = join(fixtureDir, 'rapier.mjs');
// The code under test is the real transformed loader; only its ?url import
// becomes a file URL, which the tests' fake fetch reads.
await writeFile(
  fixture,
  (await transformed()).replace(
    /^import (\w+) from "\.\/rapier_wasm2d_bg\.wasm\?url";$/m,
    (_line, name: string) =>
      `const ${name} = ${JSON.stringify(pathToFileURL(WASM).href)};`,
  ),
);

/** A fresh copy of the transformed loader, with its own WebAssembly state. */
async function freshRapier(tag: string): Promise<Rapier> {
  return asRapier(await import(`${pathToFileURL(fixture).href}?${tag}`));
}

test.after(() => rm(fixtureDir, { recursive: true, force: true }));

void test('the plugin keeps the deterministic Rapier out of pre-bundling and leaves every other module, the non-deterministic build included, alone', async () => {
  assert.deepEqual(plugin.config(), { optimizeDeps: { exclude: [PACKAGE] } });
  assert.equal(await plugin.transform('', '/unrelated/rapier.mjs'), undefined);
  assert.equal(
    await plugin.transform(
      source,
      '/x/@dimforge/rapier2d-compat/dist/rapier.mjs',
    ),
    undefined,
  );
});

void test('a changed inline engine, network loader or pinned WebAssembly fails the transform with a re-pin instruction', async () => {
  await assert.rejects(
    plugin.transform(source.replaceAll('module_or_path:', 'other:'), LOADER),
    /Rapier loader or WebAssembly changed\. Recheck its WebAssembly features/,
  );
  await assert.rejects(
    plugin.transform(source.replace('fetch(', 'otherFetch('), LOADER),
    /Rapier network loader changed/,
  );
  await assert.rejects(
    plugin.transform(
      source.replace('toByteArray("AGFzbQ', 'toByteArray("BGFzbQ'),
      LOADER,
    ),
    /Rapier loader or WebAssembly changed/,
  );
});

void test('the transform swaps the 2 MB inline engine for one ?url import of the pinned wasm, stable across query strings and Windows paths', async () => {
  const code = await transformed(`${LOADER}?v=1`);
  assert.ok(
    code.length < source.length / 4,
    `${code.length} of ${source.length}`,
  );
  assert.deepEqual(code.match(/[\w./-]+\.wasm\?url/g), [
    './rapier_wasm2d_bg.wasm?url',
  ]);
  assert.equal(code.includes('toByteArray("AGFzbQ'), false);
  assert.equal(await transformed(LOADER.replaceAll('/', '\\')), code);
  assert.equal(
    sha256(await readFile(WASM)),
    '2d38dc71ce71bd2d9fe3b787e4ec4bfe100f3e5e29ae9c1a2b30f8b9c40583e7',
  );
});

/** The URL a fetch was asked for. */
function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

/** A fresh loader copy whose fetch answers with respond, and the URLs it was asked for. */
async function withFetch(
  ctx: TestContext,
  tag: string,
  respond: () => Promise<Response>,
): Promise<{ rapier: Rapier; requested: string[] }> {
  const requested: string[] = [];
  ctx.mock.method(globalThis, 'fetch', (input: RequestInfo | URL) => {
    requested.push(urlOf(input));
    return respond();
  });
  return { rapier: await freshRapier(tag), requested };
}

void test('the transformed loader fetches the pinned wasm URL once, on init and not on import, and then runs Rapier 0.20.0', async (t) => {
  const bytes = await readFile(WASM);
  const { rapier, requested } = await withFetch(t, 'native', () =>
    Promise.resolve(served(bytes)),
  );
  assert.deepEqual(requested, [], 'import alone does not start physics');
  await rapier.init();
  assert.equal(rapier.version(), '0.20.0');
  assert.deepEqual(requested, [pathToFileURL(WASM).href]);
});

void test('without instantiateStreaming the transformed loader compiles the fetched bytes as an ArrayBuffer, after one request, and runs Rapier 0.20.0', async (t) => {
  const bytes = await readFile(WASM);
  const streaming = Object.getOwnPropertyDescriptor(
    WebAssembly,
    'instantiateStreaming',
  );
  Object.defineProperty(WebAssembly, 'instantiateStreaming', {
    value: undefined,
    configurable: true,
  });
  t.after(() => {
    if (streaming !== undefined)
      Object.defineProperty(WebAssembly, 'instantiateStreaming', streaming);
  });
  const compile = t.mock.method(WebAssembly, 'instantiate');
  const { rapier, requested } = await withFetch(t, 'legacy', () =>
    Promise.resolve(served(bytes)),
  );
  await rapier.init();
  assert.equal(rapier.version(), '0.20.0');
  assert.deepEqual(requested, [pathToFileURL(WASM).href]);
  assert.equal(compile.mock.callCount(), 1);
  assert.equal(
    compile.mock.calls[0]?.arguments[0] instanceof ArrayBuffer,
    true,
  );
});

void test('a wasm served under another MIME type warns once, falls back to compiling its bytes after one request, and runs Rapier 0.20.0', async (t) => {
  const bytes = await readFile(WASM);
  const warn = t.mock.method(console, 'warn', () => undefined);
  const compile = t.mock.method(WebAssembly, 'instantiate');
  const { rapier, requested } = await withFetch(t, 'mime', () =>
    Promise.resolve(
      new Response(Uint8Array.from(bytes), {
        headers: { 'Content-Type': 'application/octet-stream' },
      }),
    ),
  );
  await rapier.init();
  assert.equal(rapier.version(), '0.20.0');
  assert.deepEqual(requested, [pathToFileURL(WASM).href]);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(String(warn.mock.calls[0]?.arguments[0]), /application\/wasm/);
  assert.equal(
    compile.mock.calls[0]?.arguments[0] instanceof ArrayBuffer,
    true,
  );
});

void test('an offline fetch rejects init with its own error after one request, so the caller can show it and retry', async (t) => {
  const { rapier, requested } = await withFetch(t, 'offline', () =>
    Promise.reject(new TypeError('offline')),
  );
  await assert.rejects(rapier.init(), /offline/);
  assert.equal(requested.length, 1);
});

void test('a served file that is not WebAssembly rejects init with a CompileError after one request', async (t) => {
  const { rapier, requested } = await withFetch(t, 'invalid', () =>
    Promise.resolve(served(Uint8Array.of(0))),
  );
  await assert.rejects(rapier.init(), WebAssembly.CompileError);
  assert.equal(requested.length, 1);
});

void test('a stalled fetch or compile times out after 20 s, aborts, and frees the retry without a late engine swap', async (t) => {
  const rapier = await freshRapier('stalled');
  const bytes = await readFile(WASM);
  const stalled = Promise.withResolvers<Response>();
  const started = Promise.withResolvers<void>();
  const compilation =
    Promise.withResolvers<WebAssembly.WebAssemblyInstantiatedSource>();
  const signals: (AbortSignal | null | undefined)[] = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(
    globalThis,
    'fetch',
    (_url: RequestInfo | URL, options?: RequestInit) => {
      signals.push(options?.signal);
      return signals.length === 1
        ? stalled.promise
        : Promise.resolve(served(bytes));
    },
  );
  const native = WebAssembly.instantiateStreaming;
  const compiler = t.mock.method(WebAssembly, 'instantiateStreaming', () => {
    started.resolve();
    return compilation.promise;
  });
  const attempt = () =>
    rapier.init().then(
      () => 'loaded',
      (failure: unknown) => String(failure),
    );
  const network = attempt();
  t.mock.timers.tick(20_000);
  assert.match(await Promise.race([network, nextTurn('pending')]), /timed out/);
  assert.equal(signals[0]?.aborted, true);
  const engine = attempt();
  await started.promise;
  t.mock.timers.tick(20_000);
  assert.match(await Promise.race([engine, nextTurn('pending')]), /timed out/);
  assert.equal(signals[1]?.aborted, true);
  compiler.mock.restore();
  await rapier.init();
  assert.equal(rapier.version(), '0.20.0');
  assert.equal(signals.length, 3);
  // A valid but empty module would replace the live bindings if the
  // abandoned compile were allowed to commit after the retry.
  compilation.resolve(
    await native(served(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0))),
  );
  stalled.reject(new Error('Late network error'));
  await nextTurn();
  assert.equal(rapier.version(), '0.20.0');
});

void test('a Vite build of an entry using @kiln/physics emits one hashed wasm and keeps Rapier in a chunk the entry reaches only by import()', async (t) => {
  const dir = realpathSync(await mkdtemp(join(tmpdir(), 'kiln-wasm-build-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(
    join(dir, 'index.html'),
    '<script type="module" src="./main.js"></script>\n',
  );
  await writeFile(
    join(dir, 'main.js'),
    `import { loadPhysics } from ${JSON.stringify(join(ROOT, 'packages/physics/src/index.ts'))};\nglobalThis.startPhysics = loadPhysics;\n`,
  );
  await build({
    root: dir,
    configFile: false,
    logLevel: 'silent',
    plugins: [wasmAsset()],
    build: { outDir: join(dir, 'dist'), emptyOutDir: true },
  });
  const assets = (await readdir(join(dir, 'dist/assets'))).sort();
  const wasms = assets.filter((name) => name.endsWith('.wasm'));
  assert.equal(wasms.length, 1, assets.join(', '));
  assert.match(wasms[0] ?? '', /^rapier_wasm2d_bg-[\w-]{8}\.wasm$/);
  assert.equal(
    sha256(await readFile(join(dir, 'dist/assets', wasms[0] ?? ''))),
    sha256(await readFile(WASM)),
  );
  const scripts = await Promise.all(
    assets
      .filter((name) => name.endsWith('.js'))
      .map(async (name) => ({
        name,
        code: await readFile(join(dir, 'dist/assets', name), 'utf8'),
      })),
  );
  const html = await readFile(join(dir, 'dist/index.html'), 'utf8');
  const entry = scripts.find(({ name }) => html.includes(name));
  const engine = scripts.filter(({ code }) => code.includes(wasms[0] ?? ''));
  assert.equal(engine.length, 1, 'one chunk holds Rapier and names the wasm');
  assert.deepEqual(
    scripts
      .filter(({ code }) => code.includes('kiln-first-contact'))
      .map(({ name }) => name),
    engine.map(({ name }) => name),
    'only the lazy Rapier chunk owns the contact worker',
  );
  assert.notEqual(entry?.name, engine[0]?.name);
  assert.equal(entry?.code.includes('rawphysicspipeline'), false);
  assert.match(
    entry?.code ?? '',
    new RegExp(`import\\(\\S*${engine[0]?.name ?? 'none'}`),
  );
  assert.equal(
    scripts.some(({ code }) => code.includes('AGFzbQ')),
    false,
  );
});
