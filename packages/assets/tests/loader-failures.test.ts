import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { type AssetLoader, LOAD_POLICY } from '../src/index.ts';
import {
  fakePicture,
  live,
  loaderOver,
  servedMedia,
  settle,
} from './support/fixture.ts';

const PONY = '/art/pony.webp';

/** Moves the mocked clock on by `ms` and lets what it wakes run. */
async function wait(t: test.TestContext, ms: number): Promise<void> {
  t.mock.timers.tick(ms);
  await settle();
  await settle();
}

void test('LOAD_POLICY holds design 3.5: six requests at once, 15 s per attempt, two retries after 0.5 s and 1.5 s', () => {
  assert.deepEqual(
    { ...LOAD_POLICY, backoffMs: [...LOAD_POLICY.backoffMs] },
    { parallel: 6, timeoutMs: 15_000, retries: 2, backoffMs: [500, 1500] },
  );
});

void test('a picture answering 404 is tried three times, 0.5 s then 1.5 s apart, and the load resolves failed with the rest of the group held', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const media = servedMedia().route(PONY, 404);
  const loader = loaderOver(media);
  const done = loader.load('farm', { owner: {}, signal: live() });
  await settle();
  assert.equal(media.requested(PONY), 1);
  await wait(t, 499);
  assert.equal(media.requested(PONY), 1);
  await wait(t, 1);
  assert.equal(media.requested(PONY), 2);
  await wait(t, 1500);
  assert.equal(media.requested(PONY), 3);
  const report = await done;
  assert.equal(report.outcome, 'failed');
  assert.deepEqual(report.loaded, ['faces', 'farm']);
  assert.deepEqual(report.failed, [
    {
      id: 'pony',
      url: PONY,
      reason: 'http',
      status: 404,
      attempts: 3,
      message: 'HTTP 404',
    },
  ]);
  assert.equal(loader.bitmap('pony'), null);
});

void test('a request that never answers times out after 15 s each attempt, and three timeouts fail the picture with reason timeout and no status', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const media = servedMedia().route(PONY, 'hang');
  const loader = loaderOver(media);
  const done = loader.load('farm', { owner: {}, signal: live() });
  await settle();
  await wait(t, 14_999);
  assert.equal(media.requested(PONY), 1);
  await wait(t, 1);
  await wait(t, 500);
  assert.equal(media.requested(PONY), 2);
  await wait(t, 15_000);
  await wait(t, 1500);
  await wait(t, 15_000);
  const report = await done;
  assert.deepEqual(
    report.failed.map(({ reason, status, attempts }) => [
      reason,
      status,
      attempts,
    ]),
    [['timeout', 0, 3]],
  );
  assert.equal(media.requested(PONY), 3);
});

void test('an attempt that gets no response is retried, and the bytes of the second attempt load the picture', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const media = servedMedia().route(PONY, 'offline', fakePicture(16, 8, 32));
  const loader = loaderOver(media);
  const done = loader.load('farm', { owner: {}, signal: live() });
  await settle();
  await wait(t, 500);
  const report = await done;
  assert.equal(report.outcome, 'loaded');
  assert.equal(media.requested(PONY), 2);
  assert.equal(loader.bitmap('pony')?.width, 16);
});

void test('bytes that are no picture fail to decode on every attempt and the report says decode with the decoder message', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const media = servedMedia().route(PONY, new Uint8Array(32));
  const loader = loaderOver(media);
  const done = loader.load('farm', { owner: {}, signal: live() });
  await settle();
  await wait(t, 500);
  await wait(t, 1500);
  const report = await done;
  assert.deepEqual(report.failed, [
    {
      id: 'pony',
      url: PONY,
      reason: 'decode',
      status: 0,
      attempts: 3,
      message: 'The source image cannot be decoded.',
    },
  ]);
  assert.equal(loader.encoded('pony'), null);
});

void test('a font whose bytes the page refuses fails with reason decode, and the rest of its group still loads', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const media = servedMedia().route('/fonts/bold.woff2', new Uint8Array(8));
  const loader = loaderOver(media);
  const done = loader.load('boot', { owner: {}, signal: live() });
  await settle();
  await wait(t, 500);
  await wait(t, 1500);
  const report = await done;
  assert.deepEqual(
    report.failed.map(({ id, reason }) => [id, reason]),
    [['bold', 'decode']],
  );
  assert.deepEqual(report.loaded, ['faces']);
  assert.equal(media.faces.length, 0);
});

void test('a failed picture is not kept, so the next load of its group requests it again and loads it once the server has it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const media = servedMedia().route(PONY, 404);
  const loader = loaderOver(media);
  const owner = {};
  const first = loader.load('farm', { owner, signal: live() });
  await settle();
  await wait(t, 500);
  await wait(t, 1500);
  assert.equal((await first).outcome, 'failed');
  media.route(PONY, fakePicture(16, 8, 32));
  const second = await loader.load('farm', { owner, signal: live() });
  assert.equal(second.outcome, 'loaded');
  assert.equal(media.requested(PONY), 4);
  assert.equal(media.requested('/arcade/faces.webp'), 1);
});

void test('load of a group the catalog lacks resolves unknown-group without a request, rather than rejecting', async () => {
  const media = servedMedia();
  const loader: AssetLoader<string, string> = loaderOver(media);
  const report = await loader.load('farmyard', { owner: {}, signal: live() });
  assert.deepEqual(report, {
    group: 'farmyard',
    outcome: 'unknown-group',
    loaded: [],
    failed: [],
    aborted: [],
  });
  assert.deepEqual(media.requests, []);
});

void test('a progress callback that throws reaches the page as an uncaught error for each call, and load() still resolves loaded', async () => {
  const script = fileURLToPath(
    new URL('support/throwing-progress.ts', import.meta.url),
  );
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['--import', 'tsx', script],
    { cwd: root },
  );
  assert.deepEqual(JSON.parse(stdout), {
    report: {
      group: 'farm',
      outcome: 'loaded',
      loaded: ['faces', 'pony', 'farm'],
      failed: [],
      aborted: [],
    },
    uncaught: ['progress 1 broke', 'progress 2 broke', 'progress 3 broke'],
  });
});
