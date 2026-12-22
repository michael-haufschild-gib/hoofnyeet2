// Android’s installed JS bridge, packaged web files and production entry point.
// Only the OS callbacks and the device's bundled file server are simulated.
import { chromium } from '@playwright/test';
import { android } from './android-phone.mjs';
import {
  vibrationJourney,
  unavailableMotor,
  vibrationRestore,
} from './haptics/android.mjs';
import { thermalJourney, saverJourney } from './thermal/android.mjs';
import assert from 'node:assert/strict';
import { readFileSync as read } from 'node:fs';
import { join } from 'node:path';
const root = 'output/mobile-native/android/app/src/main/assets/public';
const files = new Map(
  JSON.parse(read('output/mobile/app/player.json', 'utf8')).files.map((r) => [
    r.path,
    r,
  ]),
);
const url = 'https://localhost/';
const bridge = read(
  'apps/mobile/node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js',
  'utf8',
);
const registry = read('apps/mobile/tests/bridge.js', 'utf8');
const button = (page, name) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const tap = (page, name) => button(page, name).tap();
const back = async (page) =>
  assert.equal(await page.evaluate(() => window.phone.pop()), 1);
const activity = async (page, status) =>
  assert.equal(
    await page.evaluate((active) => window.phone.activity(active), status),
    1,
  );
const paused = (page) => button(page, 'Back to the violence').waitFor();
const playing = (page) => button(page, 'Pause').waitFor();
const title = (page) => button(page, 'Start kicking').waitFor();
async function check(browser, exercise, options = {}) {
  const context = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    offline: true,
    serviceWorkers: 'block',
    viewport: options.viewport ?? { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const issues = [],
    seen = new Set();
  const pending = new Map();
  try {
    await context.route('**/*', async (route) => {
      const loc = new URL(route.request().url());
      const path = decodeURIComponent(
        loc.pathname === '/' ? '/index.html' : loc.pathname,
      );
      const file = files.get(path);
      if (!file || loc.origin !== 'https://localhost') {
        issues.push(loc.href);
        return route.abort();
      }
      seen.add(path);
      if (pending.has(path)) await pending.get(path);
      await route.fulfill({
        body: read(join(root, path)),
        contentType: file.type,
      });
    });
    const setup = `(${android.toString()})(${JSON.stringify(options)});`;
    await context.addInitScript([setup, bridge, registry].join('\n'));
    const page = await context.newPage();
    page.on('pageerror', (e) => issues.push(e.message));
    await page.goto(url);
    const platform = await page.evaluate(() => window.Capacitor.getPlatform());
    assert.equal(platform, 'android');
    const receipt = await exercise(page, pending);
    const result = await page.evaluate(() => ({
      debug: !!window.__fury || !!window.__kiln,
      errors: window.phone.errors,
    }));
    assert.deepEqual(result, { debug: false, errors: [] });
    assert.deepEqual(issues, []);
    console.log(exercise.name, seen.size, 'local files');
    return receipt;
  } finally {
    await context.close();
  }
}
async function launch(page) {
  await title(page);
  await tap(page, 'Free Play');
  await button(page, 'Play level 1').waitFor();
  await back(page);
  await title(page);
  await tap(page, 'Start kicking');
  await tap(page, 'From start');
  await playing(page);
  await back(page);
  await paused(page);
  await back(page);
  await playing(page);
  await page.evaluate(() => window.phone.lease('route'));
  await paused(page);
  await tap(page, 'Back to the violence');
  await playing(page);
  await activity(page, false);
  await paused(page);
  await activity(page, true);
  await paused(page);
  await tap(page, 'Back to the violence');
  await playing(page);
  await page.waitForFunction(() => window.phone.records[0].text !== null);
}
async function locked(page) {
  await button(page, 'Try again').waitFor();
  assert.match(await page.getByRole('alert').innerText(), /last save/);
  assert.equal(
    await page.evaluate(() =>
      window.phone.calls.includes('FuryProfile.commit'),
    ),
    false,
  );
}
async function recover(page) {
  await title(page);
  await tap(page, 'Controls');
  await back(page);
  await title(page);
  await tap(page, 'Free Play');
  await tap(page, 'Play level 1');
  await playing(page);
  await page.waitForFunction(() => window.phone.focus.state === 'denied');
  await back(page);
  await paused(page);
  await page.evaluate(() => {
    window.phone.deny = false;
  });
  await activity(page, false);
  await activity(page, true);
  await tap(page, 'Back to the violence');
  await playing(page);
  await page.waitForFunction(() => window.phone.focus.state === 'granted');
  await back(page);
  await paused(page);
  await tap(page, 'Flee to the title');
  await title(page);
  await back(page);
  await page.waitForFunction(() => window.phone.minimized === 1);
  const current = await page.evaluate(() => window.phone.records[0].text);
  assert.equal(current && JSON.parse(current).data.run, null);
}
async function backDuringLoad(page, pending) {
  const sky = '/arcade/places/place-25.webp';
  const gate = Promise.withResolvers();
  pending.set(sky, gate.promise);
  try {
    await tap(page, 'I wanna watch');
    await page.getByRole('spinbutton').fill('25');
    await Promise.all([
      page.waitForRequest((request) => new URL(request.url()).pathname === sky),
      tap(page, 'Watch level 25'),
    ]);
    await page.getByRole('progressbar', { name: /^Level 25 / }).waitFor();
    await back(page);
    await button(page, /Keep kicking.*level 3/).waitFor();
  } finally {
    pending.delete(sky);
    gate.resolve();
  }
}
async function kick(page) {
  await page.evaluate(() => {
    window.phone.kick = null;
    window.addEventListener(
      'keydown',
      (event) => {
        window.phone.kick = event.defaultPrevented;
      },
      { once: true },
    );
  });
  await page.keyboard.press('d');
  return page.evaluate(() => window.phone.kick);
}
async function restore(page, pending) {
  const keep = button(page, /Keep kicking.*level 3/);
  const record = () => page.evaluate(() => window.phone.records[0]);
  await keep.waitFor();
  await page.waitForFunction(() => window.phone.records[0].revision > 0);
  const career = await record();
  await backDuringLoad(page, pending);
  assert.deepEqual(await record(), career);

  await tap(page, 'I wanna watch');
  await tap(page, 'Watch level 1');
  await button(page, 'Stop').waitFor();
  await page.locator('.fury-loading').waitFor({ state: 'detached' });
  await activity(page, false);
  const resume = button(page, 'Keep watching');
  await resume.waitFor();
  await activity(page, true);
  await resume.tap();
  await resume.waitFor({ state: 'detached' });
  assert.equal(await kick(page), false);
  await tap(page, 'Stop');
  await keep.waitFor();
  assert.deepEqual(await record(), career);
  assert.equal(await page.evaluate(() => window.phone.minimized), 0);

  await keep.tap();
  await playing(page);
  assert.equal(await kick(page), true);
  await page.keyboard.press('Escape');
  await paused(page);
  await tap(page, 'Back to the violence');
  await playing(page);
  await back(page);
  await paused(page);
  const migrated = await page.evaluate(() =>
    JSON.parse(window.phone.records[0].text),
  );
  assert.equal(migrated.version, 20);
  assert.equal(migrated.data.run.seed, 11);
}
const browser = await chromium.launch({ args: ['--enable-gpu'] });
try {
  await check(browser, launch);
  await check(browser, locked, { locked: true });
  await check(browser, recover, {
    deny: true,
    viewport: { width: 844, height: 390 },
  });
  await check(browser, restore, {
    campaign: read('games/fury/tests/fixtures/fury-save-v19.json', 'utf8'),
  });
  await check(browser, thermalJourney);
  await check(browser, saverJourney);
  await check(browser, unavailableMotor, { motor: 'missing' });
  await check(browser, unavailableMotor, { motor: false });
  await check(browser, unavailableMotor, { motor: 'failed' });
  const saved = await check(browser, vibrationJourney, { motor: true });
  await check(browser, vibrationRestore, { motor: true, saved });
} finally {
  await browser.close();
}
