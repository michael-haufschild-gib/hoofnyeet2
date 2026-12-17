import assert from 'node:assert/strict';
import test from 'node:test';
import { mediaUrl } from '../src/index.ts';
import {
  fakePicture,
  live,
  loaderOver,
  servedMedia,
} from './support/fixture.ts';

const VERSIONS = {
  '/arcade/faces.webp': '/arcade/faces.webp?v=0123456789ab',
  '/art/pony.webp': '/art/pony.webp?v=ba9876543210',
};

/** Runs `body` with `__KILN_MEDIA__` defined as the build injects it, then removes it. */
async function withVersions(body: () => Promise<void> | void): Promise<void> {
  Reflect.set(globalThis, '__KILN_MEDIA__', VERSIONS);
  try {
    await body();
  } finally {
    Reflect.deleteProperty(globalThis, '__KILN_MEDIA__');
  }
}

void test('mediaUrl returns the path unchanged when no build injected __KILN_MEDIA__, as under the dev server and in node', () => {
  assert.equal(mediaUrl('/arcade/faces.webp'), '/arcade/faces.webp');
});

void test('mediaUrl returns a path at its version from the injected table, and any path the table lacks unchanged', async () => {
  await withVersions(() => {
    assert.equal(mediaUrl('/art/pony.webp'), '/art/pony.webp?v=ba9876543210');
    assert.equal(mediaUrl('/audio/farm.mp3'), '/audio/farm.mp3');
    assert.equal(mediaUrl('toString'), 'toString');
  });
});

void test('AssetLoader requests every entry at its build version, so a release refetches exactly the files whose bytes changed', async () => {
  const media = servedMedia()
    .route(VERSIONS['/arcade/faces.webp'], fakePicture(30, 20, 64))
    .route(VERSIONS['/art/pony.webp'], fakePicture(16, 8, 32));
  const loader = loaderOver(media);
  await withVersions(async () => {
    const report = await loader.load('farm', { owner: {}, signal: live() });
    assert.equal(report.outcome, 'loaded');
  });
  assert.deepEqual(media.requests, [
    '/arcade/faces.webp?v=0123456789ab',
    '/art/pony.webp?v=ba9876543210',
    '/audio/farm.mp3',
  ]);
});
