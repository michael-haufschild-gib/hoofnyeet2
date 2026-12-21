// Android’s installed JS bridge, packaged web files and production entry point.
// Only the OS callbacks and the device's bundled file server are simulated.
import { chromium } from '@playwright/test';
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
    const setup =
      '(' + android.toString() + ')(' + JSON.stringify(options) + ');';
    await context.addInitScript({
      content: [setup, bridge, registry].join('\n'),
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => issues.push(e.message));
    await page.goto(url);
    assert.equal(
      await page.evaluate(() => window.Capacitor.getPlatform()),
      'android',
    );
    await exercise(page, pending);
    const result = await page.evaluate(() => ({
      debug: !!window.__fury || !!window.__kiln,
      errors: window.phone.errors,
    }));
    assert.deepEqual(result, { debug: false, errors: [] });
    assert.deepEqual(issues, []);
    console.log(exercise.name, seen.size, 'local files');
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
} finally {
  await browser.close();
}

function android({ campaign = null, locked = false, deny = false }) {
  const game = 'hoof-and-yeet:fury';
  const records = [game, game + ':v1', game + ':keyboard', 'kiln:boot'].map(
    (key) => ({ key, text: key === game ? campaign : null, revision: 0 }),
  );
  const handles = new Map();
  const phone = {
    records,
    calls: [],
    minimized: 0,
    active: true,
    deny,
    focus: { state: 'idle', sequence: 0, interruptedAt: 0 },
    errors: [],
  };
  function reply({ callbackId, pluginId, methodName }, result, save = false) {
    const data = JSON.stringify({
      callbackId,
      pluginId,
      methodName,
      save,
      ...result,
    });
    window.androidBridge.onmessage({ data });
  }
  function emit(name, data) {
    let count = 0;
    for (const call of handles.values()) {
      if (call.options.eventName !== name) continue;
      reply(call, { success: true, data }, true);
      count++;
    }
    return count;
  }
  phone.lease = (state) => {
    const { sequence, interruptedAt } = phone.focus;
    const lost = ['lost', 'interrupted', 'route'].includes(state);
    phone.focus = {
      state,
      sequence: sequence + 1,
      interruptedAt: lost ? sequence + 1 : interruptedAt,
    };
    emit('focusChange', phone.focus);
    return phone.focus;
  };
  phone.activity = (isActive) => {
    phone.active = isActive;
    return emit('appStateChange', { isActive });
  };
  phone.pop = () => emit('backButton', { canGoBack: false });
  window.phone = phone;
  window.Capacitor = { DEBUG: false, isLoggingEnabled: false, Plugins: {} };
  window.CapacitorNativeConfig = { cookiesEnabled: false, httpEnabled: false };
  window.WEBVIEW_SERVER_URL = 'https://localhost';
  function commit({ key, text, revision, generation }) {
    const dest = records.find((record) => record.key === key);
    if (!dest || generation !== 'a1' || dest.revision >= revision)
      throw new Error('Unexpected write');
    dest.text = text;
    dest.revision = revision;
    return { revision, status: 'ok' };
  }
  function invoke(key, options) {
    switch (key) {
      case 'FuryProfile.load':
        return { generation: 'a1', records };
      case 'FuryProfile.commit':
        return commit(options);
      case 'FuryFocus.getState':
        return phone.focus;
      case 'FuryFocus.acquire':
        return phone.lease(phone.deny ? 'denied' : 'granted');
      case 'FuryFocus.abandon':
        return phone.lease('idle');
      case 'App.getState':
        return { isActive: phone.active };
      case 'App.minimizeApp':
        phone.minimized++;
        return;
      case 'Haptics.impact':
        return;
      default:
        throw new Error(key);
    }
  }
  function receive(call) {
    const { callbackId, pluginId, methodName, options } = call;
    const key = pluginId + '.' + methodName;
    phone.calls.push(key);
    if (methodName === 'addListener') {
      handles.set(callbackId, call);
      return;
    }
    if (methodName === 'removeListener') {
      handles.delete(options.callbackId);
      return;
    }
    if (locked && key === 'FuryProfile.load') {
      reply(call, { success: false, error: { message: 'device locked' } });
      return;
    }
    try {
      reply(call, { success: true, data: invoke(key, options) });
    } catch (error) {
      phone.errors.push(error.message);
      reply(call, { success: false, error: { message: error.message } });
    }
  }
  window.androidBridge = {
    postMessage: (encoded) =>
      queueMicrotask(() => receive(JSON.parse(encoded))),
  };
}
