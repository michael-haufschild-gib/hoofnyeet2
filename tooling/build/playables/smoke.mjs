import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { archiveMembers } from '../../desktop/archive.mjs';
import { repo } from '../../portable/source.mjs';
import { digest } from '../../portable/identity.mjs';
import { playerContentType } from '../renderer.mjs';
import { portalFrame, portalResponse, testPortal } from './portal.mjs';
import { playPortal } from './journey.mjs';

const sdk = 'https://www.youtube.com/game_api/v1';
const guest = 'https://game.invalid/channel/build-1/';
const entry = guest + 'index.html';
const player = 'https://player.invalid/';
const timeout = 45000;

async function inventory() {
  const root = join(repo, 'output/youtube');
  const archive = readFileSync(join(root, 'app/hoof-and-yeet.zip'));
  const receipt = JSON.parse(readFileSync(join(root, 'receipt.json'), 'utf8'))
    .stamp.playables;
  assert.equal(digest(archive), receipt.digest);
  const files = new Map();
  for (const member of archiveMembers(archive)) {
    const chunks = [];
    for await (const chunk of member.chunks()) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const contentType = playerContentType(member.name);
    files.set(guest + member.name, { body, contentType });
  }
  assert.equal(files.size, receipt.files);
  return files;
}

function compressed(file) {
  return /^(text\/|application\/(wasm|json)|image\/svg)/.test(file.contentType)
    ? gzipSync(file.body).length
    : file.body.length;
}

// Install before the SDK. A blocked first script would otherwise look like a slow cloud read.
function watchPolicy() {
  if (window === window.top) return;
  const describe = (value) => {
    if (!value) return 'unknown';
    const url = URL.parse(value);
    if (!url) return value;
    if (url.origin === location.origin) return url.pathname;
    return url.origin === 'null' ? url.protocol : url.origin;
  };
  document.addEventListener(
    'securitypolicyviolation',
    (event) => {
      const { effectiveDirective, blockedURI, sourceFile, lineNumber } = event;
      throw new Error(
        'Playables CSP ' +
          event.disposition +
          ' ' +
          effectiveDirective +
          ' blocked ' +
          describe(blockedURI) +
          ' from ' +
          describe(sourceFile) +
          ':' +
          lineNumber,
      );
    },
    true,
  );
}

async function serve(page, files, kind, previous) {
  const matches =
    kind === 'fresh'
      ? ['plush-swing', 'kick'].map((sound) => ({
          sound,
          data: [...files.get(guest + 'audio/' + sound + '.mp3').body],
        }))
      : [];
  const rejected = [];
  const seen = [];
  await page.addInitScript(watchPolicy);
  await page.context().route('**/*', (route) => {
    const url = route.request().url();
    if (url === player)
      return route.fulfill({
        contentType: 'text/html',
        body: portalFrame(entry),
      });
    if (url === sdk)
      return route.fulfill({
        contentType: 'text/javascript',
        body: testPortal(kind, previous, matches),
      });
    const path = url.split('?')[0];
    const file = files.get(path);
    if (!file) {
      rejected.push(url);
      return route.abort('failed');
    }
    seen.push(file);
    return route.fulfill(portalResponse(entry, path, file));
  });
  const loaded = page.waitForEvent('framenavigated', (frame) =>
    frame.url().startsWith(guest),
  );
  await page.goto(player, { waitUntil: 'domcontentloaded' });
  const frame = await loaded;
  await frame.waitForFunction(() => window.probe?.events.includes('read'));
  return { frame, seen, rejected };
}

const button = (frame, name) =>
  frame.getByRole('button', { name, exact: true });

async function firstFrame(frame) {
  await frame.evaluate(() => {
    window.probe.pause();
    window.probe.release();
  });
  await expect(frame.locator('body')).toHaveAttribute('inert', '');
  assert.deepEqual(await frame.evaluate(() => window.probe.events), [
    'frame',
    'read',
  ]);
  await frame.evaluate(() => window.probe.resume());
  await expect(button(frame, 'Start kicking')).toBeVisible({ timeout });
}

async function recover(frame, kind) {
  if (kind === 'failed' || kind === 'stalled') {
    if (kind === 'stalled') {
      await frame.evaluate(() => window.probe.pause());
      assert.deepEqual(await frame.evaluate(() => window.probe.events), [
        'frame',
        'read',
      ]);
      await frame.evaluate(() => window.probe.resume());
    }
    await button(frame, 'Try again').click();
  } else {
    await button(frame, 'Play without saving').click();
  }
  await expect(button(frame, 'Start kicking')).toBeVisible({ timeout });
  const { events, saved } = await frame.evaluate(() => ({
    events: window.probe.events,
    saved: window.probe.saved,
  }));
  assert.equal(
    events.filter((e) => e === 'read').length,
    kind === 'future' ? 1 : 2,
  );
  if (kind === 'stalled') {
    await frame.evaluate(() => window.probe.release());
    await button(frame, 'Free Play').tap();
    await button(frame, 'Back').tap();
    await expect(button(frame, 'Start kicking')).toBeVisible();
    await expect(frame.getByText('Unsaved play', { exact: true })).toHaveCount(
      0,
    );
    await expect(button(frame, 'Try again')).toHaveCount(0);
  }
  if (kind === 'future') {
    assert.equal(saved, '{"version":99}');
    assert.equal(events.includes('write'), false);
    await expect(
      frame.getByText('Unsaved play', { exact: true }),
    ).toBeVisible();
  }
}

async function enterPortal(frame, kind) {
  if (kind === 'hold') await firstFrame(frame);
  else if (['failed', 'future', 'stalled'].includes(kind))
    await recover(frame, kind);
  await frame.waitForFunction(() => window.probe.events.includes('ready'));
}

async function exercise(browser, files, kind, previous = '') {
  const small = kind !== 'hold' && kind !== 'fresh';
  const page = await browser.newPage({
    viewport: small
      ? { width: 390, height: 844 }
      : { width: 1160, height: 708 },
    hasTouch: small,
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(timeout);
  const run = async () => {
    const { frame, seen, rejected } = await serve(page, files, kind, previous);
    await enterPortal(frame, kind);
    const startup = seen.reduce((sum, file) => sum + compressed(file), 0);
    assert.ok(startup < 30 * 1024 * 1024, 'Startup exceeds 30 MiB');
    const timing = await playPortal(kind, page, frame);
    if (timing)
      process.stdout.write(
        JSON.stringify({
          engine: browser.browserType().name(),
          ms: timing,
          throughKickBytes: seen.reduce((n, f) => n + f.body.length, 0),
          throughKickEstimate: seen.reduce((n, f) => n + compressed(f), 0),
        }) + '\n',
      );
    assert.deepEqual(rejected, []);
    const result = await frame.evaluate(() => ({
      forbidden: window.probe.forbidden,
      events: window.probe.events,
      debug: ['__kiln', '__fury'].filter((k) => k in window),
    }));
    assert.deepEqual(result.forbidden, []);
    assert.deepEqual(result.debug, []);
    assert.deepEqual(
      result.events.filter((e) => e !== 'read' && e !== 'write'),
      ['frame', 'ready'],
    );
    process.stdout.write(
      [
        browser.browserType().name(),
        kind,
        seen.length,
        'requests,',
        startup,
        'B startup estimate',
        result.events.join(' '),
      ].join(' ') + '\n',
    );
    const payload = await frame.evaluate(() => window.probe.saved);
    if (kind === 'hold')
      assert.ok(payload.length > 0 && Buffer.byteLength(payload) < 65536);
    return payload;
  };
  try {
    const failed = page.waitForEvent('pageerror', { timeout: 0 }).then((e) => {
      throw new Error(
        browser.browserType().name() + ' ' + kind + ' ' + e.message,
        { cause: e },
      );
    });
    return await Promise.race([failed, run()]);
  } finally {
    await page.close();
  }
}

// A separate page with no game bytes. A matching violation in any real run still fails.
async function checkPolicy(browser) {
  const probe = {
    contentType: 'text/html',
    body: '<!doctype html><script src="data:text/javascript,throw%20Error(1)"></script>',
  };
  await assert.rejects(
    exercise(browser, new Map([[entry, probe]]), 'policy'),
    /Playables CSP enforce script-src(?:-elem)? blocked data/,
  );
  process.stdout.write(
    browser.browserType().name() + ' blocked the isolated data: script\n',
  );
}

const files = await inventory();
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch({ headless: true });
  try {
    await checkPolicy(browser);
    await exercise(browser, files, 'fresh');
    const career = await exercise(browser, files, 'hold');
    const paused = await exercise(browser, files, 'evict', career);
    await exercise(browser, files, 'restore', paused);
    for (const kind of ['failed', 'future', 'stalled'])
      await exercise(browser, files, kind);
  } finally {
    await browser.close();
  }
}
