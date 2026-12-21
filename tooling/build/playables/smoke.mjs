import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { archiveMembers } from '../../desktop/archive.mjs';
import { repo } from '../../portable/source.mjs';
import { digest } from '../../portable/identity.mjs';
import { playerContentType } from '../renderer.mjs';
import { testPortal } from './portal.mjs';
import { playPortal } from './journey.mjs';

const sdk = 'https://www.youtube.com/game_api/v1';
const guest = 'https://game.invalid/channel/build-1/';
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
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === player)
      return route.fulfill({
        contentType: 'text/html',
        body:
          '<!doctype html><style>body{margin:0}iframe{display:block;border:0;width:100vw;height:100vh}</style><iframe src="' +
          guest +
          'index.html" allow="autoplay"></iframe>',
      });
    if (url === sdk)
      return route.fulfill({
        contentType: 'text/javascript',
        body: testPortal(kind, previous, matches),
      });
    const file = files.get(url.split('?')[0]);
    if (!file) {
      rejected.push(url);
      return route.abort('failed');
    }
    seen.push(file);
    return route.fulfill(file);
  });
  const loaded = page.waitForEvent('framenavigated', (frame) =>
    frame.url().startsWith(guest),
  );
  await page.goto(player, { waitUntil: 'domcontentloaded' });
  const frame = await loaded;
  await frame.waitForFunction(() => window.probe?.events.includes('read'));
  return { frame, seen, errors, rejected };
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
  try {
    const { frame, seen, errors, rejected } = await serve(
      page,
      files,
      kind,
      previous,
    );
    if (kind === 'hold') await firstFrame(frame);
    else if (kind !== 'restore' && kind !== 'fresh') await recover(frame, kind);
    await frame.waitForFunction(() => window.probe.events.includes('ready'));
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
    assert.deepEqual(errors, []);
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
  } finally {
    await page.close();
  }
}

const files = await inventory();
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch({ headless: true });
  try {
    await exercise(browser, files, 'fresh');
    const career = await exercise(browser, files, 'hold');
    await exercise(browser, files, 'restore', career);
    for (const kind of ['failed', 'future', 'stalled'])
      await exercise(browser, files, kind);
  } finally {
    await browser.close();
  }
}
