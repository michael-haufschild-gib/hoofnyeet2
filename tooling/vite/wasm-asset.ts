import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

// Pin both halves of the wasm-bindgen contract: the loader's shape below and
// these bytes. On a Rapier upgrade, re-pin after checking that the new wasm
// validates with only the post-MVP features Safari 15 brought (`wasm-opt
// --mvp-features --enable-bulk-memory --enable-nontrapping-float-to-int
// --enable-sign-ext`); the iOS 16.4 floor has them, so no MVP copy ships.
const WASM_SHA256 =
  '2d38dc71ce71bd2d9fe3b787e4ec4bfe100f3e5e29ae9c1a2b30f8b9c40583e7';
const PACKAGE = '@dimforge/rapier2d-deterministic-compat';
const LOADER = '/' + PACKAGE + '/dist/rapier.mjs';
const BINARY = 'rapier_wasm2d_bg.wasm';
const INLINE =
  /module_or_path:[\w$]+\.toByteArray\("([A-Za-z0-9+/=]+)"\)\.buffer/g;

// Keep wasm-bindgen's own streaming loader and buffer fallback. Put the
// deadline before its write to the process-wide exports object: racing only
// init() would let a slow, abandoned compile swap out a live engine.
const DOWNLOAD =
  /\("string"==typeof ([\w$]+)\|\|"function"==typeof Request&&[^;]*?=fetch\(\1\)\);(const\{instance:[\w$]+,module:[\w$]+\}=await )(async function\([\w$,]+\)\{if\("function"==typeof Response&&[\s\S]*?\})\(await \1,([\w$]+)\);/g;

const BOUNDED_WASM = `
async function loadRapierWasm(url, compile, imports) {
  const request = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Physics engine timed out. Try again.'));
      request.abort();
    }, 20000);
  });
  try {
    const pending = fetch(url, { signal: request.signal }).then(response => {
      if (request.signal.aborted) throw new Error('Physics request expired.');
      return compile(response, imports);
    });
    return await Promise.race([timeout, pending]);
  } finally {
    clearTimeout(timer);
  }
}`;

/** Routes wasm-bindgen's network load through loadRapierWasm. */
function boundDownload(source: string): string {
  const [network, duplicate] = source.matchAll(DOWNLOAD);
  if (!network || duplicate)
    throw new Error(
      '[AGENT FIX]: Rapier network loader changed. Recheck the deadline in tooling/vite/wasm-asset.ts before re-pinning.',
    );
  const [block, url, assignment, compile, imports] = network;
  return source.replace(
    block,
    () =>
      assignment +
      'loadRapierWasm(' +
      url +
      ',' +
      compile +
      ',' +
      imports +
      ');',
  );
}

/**
 * The Vite plugin that serves the deterministic Rapier build's WebAssembly
 * as one hashed asset instead of the 2 MB of base64 its loader inlines.
 * Rapier's own async loader stays: it fetches that URL within 20 s, aborts
 * on the deadline, and lets a later init() retry. A changed loader or wasm
 * fails the build until the pins are rechecked. Node (tests) never runs it
 * and decodes the inlined copy.
 */
export function wasmAsset() {
  return {
    name: 'kiln-wasm-asset',
    enforce: 'pre',
    config: () => ({ optimizeDeps: { exclude: [PACKAGE] } }),
    transform: async (source: string, id: string) => {
      const path = id.replace(/\?.*$/, '').replaceAll('\\', '/');
      if (!path.endsWith(LOADER)) return undefined;
      const bytes = await readFile(join(dirname(path), BINARY));
      const [inline, extra] = source.matchAll(INLINE);
      if (
        !inline ||
        extra ||
        inline[1] !== bytes.toString('base64') ||
        createHash('sha256').update(bytes).digest('hex') !== WASM_SHA256
      )
        throw new Error(
          '[AGENT FIX]: Rapier loader or WebAssembly changed. Recheck its WebAssembly features and the loader, then re-pin tooling/vite/wasm-asset.ts.',
        );
      const code = [
        'import rapierWasm from "./' + BINARY + '?url";',
        BOUNDED_WASM,
        boundDownload(source).replace(inline[0], 'module_or_path:rapierWasm'),
      ].join('\n');
      return { code, map: null };
    },
  } satisfies Plugin;
}
