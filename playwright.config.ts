import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * The browser specs of tooling/gates/manifest.json `tests.browser`: every
 * package, game and app workspace’s tests/browser specs (Fury's are
 * games/fury/tests/browser/fury-*.spec.ts). Each run builds the
 * root web player in e2e mode, which keeps window.__kiln, and then the package fixture
 * harness (tooling/e2e/vite.config.ts) into E2E_OUT_DIR (dist-e2e), and
 * serves it on E2E_PORT (a free port in 4300-4399), so dist/ and the dev
 * server on 1355 are never touched.
 *
 * VRT=1 is scripts/vrt.sh inside the Playwright image: it runs only the
 * stills, against a build the script made beforehand. Baselines are never
 * written unless --update-snapshots is passed.
 */

/** True when nothing listens on `port`. Synchronous: workers re-read this file. */
function isFree(port: number) {
  const probe = `require('net').createServer().once('error', () => process.exit(1)).listen(${port}, '127.0.0.1', () => process.exit(0))`;
  try {
    execFileSync(process.execPath, ['-e', probe], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function freePort() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const port = 4300 + Math.floor(Math.random() * 100);
    if (isFree(port)) return port;
  }
  throw new Error(
    'No free port in 4300-4399 for the e2e server; set E2E_PORT.',
  );
}

process.env.E2E_PORT ??= String(freePort());
const port = Number(process.env.E2E_PORT);
const vrt = process.env.VRT === '1';
const outDir = process.env.E2E_OUT_DIR ?? 'dist-e2e';
const results = process.env.E2E_RESULTS ?? 'output/playwright';
const origin = `http://127.0.0.1:${port}`;

const vite = 'node_modules/.bin/vite';
const serve = vrt
  ? `python3 -m http.server ${port} --bind 127.0.0.1 --directory ${outDir}`
  : `${vite} build --config vite.config.ts --mode e2e --outDir ${outDir} --emptyOutDir --logLevel warn && ${vite} build --config tooling/e2e/vite.config.ts --mode e2e --outDir ${outDir} --logLevel warn && ${vite} preview --outDir ${outDir} --port ${port} --strictPort`;

/** The manifest's browser spec globs (`tests.browser`). */
function browserGlobs(): string[] {
  const manifest: unknown = JSON.parse(
    readFileSync(
      new URL('tooling/gates/manifest.json', import.meta.url),
      'utf8',
    ),
  );
  const tests: unknown =
    typeof manifest === 'object' && manifest !== null
      ? Reflect.get(manifest, 'tests')
      : null;
  const globs: unknown =
    typeof tests === 'object' && tests !== null
      ? Reflect.get(tests, 'browser')
      : null;
  if (!Array.isArray(globs) || !globs.every((glob) => typeof glob === 'string'))
    throw new Error(
      '[AGENT FIX]: tooling/gates/manifest.json tests.browser must list the browser spec globs.',
    );
  return globs;
}

/** Run only by VRT=1, inside the Playwright image. */
const STILLS = 'games/fury/tests/browser/fury-stills.spec.ts';

/**
 * Every manifest spec but the stills in every engine; desktop sizes, the
 * devices' own DPR. Built only outside VRT=1: scripts/vrt.sh copies no
 * tooling/ into the image, so the manifest is not there.
 */
function engines() {
  const testMatch = browserGlobs();
  // Three software renderers contend for the same CPU during full-level
  // seeks. Let headless Chromium use the Mac GPU for live tests.
  const args = process.platform === 'darwin' ? ['--enable-gpu'] : [];
  return [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions: { args } },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
      // Full tablet seeks can submit 200,000 GL draws each. Keep a third
      // simultaneous Firefox arena off the shared Mac GPU.
      ...(process.platform === 'darwin' ? { workers: 2 } : {}),
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
      // On macOS a second WebKit fight can stall texture uploads during
      // canvas recovery past the same three-second deadline players get.
      ...(process.platform === 'darwin' ? { workers: 1 } : {}),
    },
  ].map((project) => ({ ...project, testMatch, testIgnore: STILLS }));
}

/** The stills: chromium on SwiftShader at 1280x720 and DPR 1, 2 % of pixels. */
const stills = {
  name: 'stills',
  testMatch: STILLS,
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
};

export default defineConfig({
  testDir: '.',
  testMatch: vrt ? STILLS : browserGlobs(),
  timeout: 90_000,
  expect: {
    timeout: 15_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.02 },
  },
  updateSnapshots: 'none',
  snapshotPathTemplate: '{testFileDir}/__screenshots__/{arg}{ext}',
  forbidOnly: true,
  retries: 0,
  workers: vrt ? 1 : 3,
  reporter: [
    ['list'],
    ['html', { outputFolder: results + '/report', open: 'never' }],
  ],
  outputDir: results + '/results',
  use: {
    baseURL: origin,
    // Even failure-only modes write temporary files for every passing test.
    trace: 'off',
    screenshot: process.env.FURY_GALLERY === '1' ? 'only-on-failure' : 'off',
  },
  projects: vrt ? [stills] : engines(),
  webServer: {
    command: serve,
    url: origin + '/',
    env: { HOST: '127.0.0.1', PORT: String(port) },
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: 'ignore',
    // python3 http.server logs every request on stderr.
    stderr: vrt ? 'ignore' : 'pipe',
  },
});
