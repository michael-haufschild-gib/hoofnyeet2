import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { FuryPrints } from '../../src/prints';
import { FURY_CATALOG, isMediaPath } from '../../src/media';
import { FakeMedia, fakePicture } from '../../../../packages/testkit/src/index';
import {
  AssetLoader,
  LOAD_POLICY,
} from '../../../../packages/assets/src/index';
import { resultPicture } from '../../src/content/coats';
import { FuryLoads, prepareTrip } from '../../src/loads';
import { venueAt } from '../../src/sim/content/venues';
import { createFury } from '../../src/sim/sim';
import { prepareFury } from '../../src/view/context';
import { venuePainting } from '../../src/view/players/program';
import { openingRoom } from './sound-room';

function outage(t: TestContext, missing: string, delayed: string) {
  const fetch = globalThis.fetch;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let release: () => void = () => assert.fail('Missing pending response');
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const hits: [number, number] = [0, 0];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === missing && ++hits[0] <= 3)
      return new Response('', { status: 404 });
    if (url === delayed && ++hits[1] <= 3) {
      if (hits[1] === 3) await wait;
      return new Response('', { status: 404 });
    }
    return fetch(url, init);
  });
  return { hits, release };
}

async function backoff(t: TestContext) {
  for (const delay of LOAD_POLICY.backoffMs) {
    await setImmediate();
    t.mock.timers.tick(delay);
  }
  await setImmediate();
}

void test('one Retry after a missing Honey icon and a delayed failed boss track starts the same fight with both files', async (t) => {
  const { audio, held } = await openingRoom(t, 128);
  const honey = '/arcade/gear/honey.webp';
  const { hits, release } = outage(t, honey, '/audio/boss-act1.mp3');
  const options = { seed: 11 };
  const failed = assert.rejects(prepareFury(audio, options), /Illustration/);
  await backoff(t);
  await failed;
  audio.pin([]);
  assert.deepEqual(hits, [3, 3]);
  const next = prepareFury(audio, options);
  release();
  const { art } = await next;
  try {
    assert.deepEqual(hits, [4, 4]);
    assert.equal(art.ready(honey), true);
    assert.deepEqual(held('boss-act1'), ['boss-act1']);
  } finally {
    art.dispose();
  }
});

const trips = [
  [0, '/arcade/cast/sprinkles.webp', '/arcade/diner.webp'],
  [0, '/art/candy-crematorium.webp', '/audio/candy.mp3'],
  [2, '', resultPicture(3, true, 0)],
] as const;

for (const [stop, first, delayed] of trips) {
  void test(`one Retry after a blocked image and a late failure of ${delayed} keeps the current set and loads both new files`, async (t) => {
    const { audio, held } = await openingRoom(t, 128);
    const options = {
      seed: 11,
      resume: { ...createFury({ seed: 11 }).checkpoint, stop },
    };
    const s = createFury(options);
    const { art } = await prepareFury(audio, options);
    const sky = venuePainting(venueAt(s.route, stop));
    const kept = art.get(sky);
    const missing = first || venuePainting(venueAt(s.route, stop + 1));
    const { hits, release } = outage(t, missing, delayed);
    try {
      const fail = assert.rejects(prepareTrip(art, audio, s), /Illustration/);
      await backoff(t);
      await fail;
      assert.deepEqual(hits, [3, 3]);
      const retry = prepareTrip(art, audio, s);
      release();
      await retry;
      assert.deepEqual(hits, [4, 4]);
      assert.equal(art.get(sky), kept);
      assert.equal(art.ready(missing), true);
      if (stop === 2) assert.match(art.prints.get(delayed), /^data:image/);
      else if (delayed.endsWith('.mp3'))
        assert.deepEqual(held('candy'), ['candy']);
      else assert.equal(art.ready(delayed), true);
    } finally {
      release();
      art.dispose();
    }
  });
}

function cardRun() {
  const media = new FakeMedia();
  const active = new AbortController();
  const files = new AssetLoader(FURY_CATALOG, media);
  const prints = new FuryPrints(files, () => active.signal);
  for (const stop of [0, 3]) {
    media.route(resultPicture(stop, true, 0), fakePicture(512, 512));
    for (let k = 0; k < 3; k++)
      media.route(resultPicture(stop, false, k), fakePicture(512, 512));
  }
  return { media, active, files, prints };
}

void test('the first fight fetches four portraits together and validates a single full-size bitmap at a time', async () => {
  const { media, prints, files } = cardRun();
  media.holdDecodes();
  const first = prints.prepare(0);
  await setImmediate();
  const count = media.heldDecodes;
  const transfers = media.requests.length;
  media.finishDecodes();
  await first;
  assert.deepEqual([transfers, count, media.bitmaps.length], [4, 1, 4]);
  assert.equal(files.cpuBytesOf('image'), 0);
  for (let index = 0; index < 4; index++)
    assert.match(
      prints.get(resultPicture(0, index === 3, index)),
      /^data:image\/webp;base64,/,
    );
  prints.dispose();
});

void test('the last opening portrait closes while the cast queue still has a full turn to run', async () => {
  const { media, active, prints, files } = cardRun();
  const cast = {};
  const portraits = prints.prepare(0);
  const sheets = Array.from({ length: LOAD_POLICY.parallel * 12 }, (_, i) => {
    const path = `/arcade/cast/member-${i}.webp` as const;
    media.route(path, fakePicture(64, 64));
    return files.loadFile(path, 'image', {
      owner: cast,
      signal: active.signal,
    });
  });
  await Promise.all([portraits, ...sheets]);
  const order = media.bitmaps.map((bitmap) => bitmap.open);
  assert.equal(order.filter((open) => !open).length, 4);
  assert.deepEqual(order.slice(-LOAD_POLICY.parallel), [
    true,
    true,
    true,
    true,
    true,
    true,
  ]);
  assert.equal(media.requests.length, sheets.length + 4);
  files.release(cast);
  prints.dispose();
  assert.equal(files.cpuBytes, 0);
});

void test('a new coat downloads four verdicts together but validates one 512-square picture at a time', async () => {
  const { media, prints, files } = cardRun();
  await prints.prepare(0);
  media.holdDecodes();
  const load = prints.prepare(3);
  await setImmediate();
  assert.equal(media.requests.length, 8);
  const simultaneous = media.heldDecodes;
  media.finishDecodes();
  await load;
  assert.equal(simultaneous, 1);
  assert.equal(media.bitmaps.length, 8);
  assert.equal(files.cpuBytesOf('image'), 0);
  await prints.prepare(3);
  assert.equal(media.requests.length, 8);
  assert.match(
    prints.get(resultPicture(3, false, 2)),
    /^data:image\/webp;base64,/,
  );
  prints.dispose();
});
void test('a trip cancelled during portrait validation releases the active bitmap and all later reservations', async () => {
  const { media, active, prints, files } = cardRun();
  await prints.prepare(0);
  media.holdDecodes();
  const load = prints.prepare(3);
  await setImmediate();
  active.abort();
  media.finishDecodes();
  await load;
  await setImmediate();
  assert.equal(files.cpuBytesOf('image'), 0);
  assert.equal(media.bitmaps.filter((b) => b.open).length, 0);
  assert.throws(
    () => prints.get(resultPicture(3, false, 2)),
    /No cached Fury picture/,
  );
  prints.dispose();
});

void test('a new coat reserves all four endings at the first pick, then pays without another portrait transfer', async (t) => {
  const { audio, requests } = await openingRoom(t, 128);
  const options = {
    seed: 11,
    resume: { ...createFury({ seed: 11 }).checkpoint, stop: 2 },
  };
  const s = createFury(options);
  const { art } = await prepareFury(audio, options);
  const loads = new FuryLoads(art, audio);
  try {
    const turns = () =>
      requests.filter((p) => p.startsWith('/arcade/curtain-'));
    assert.equal(turns().length, 4);
    s.phase = 'pick';
    loads.anticipate(s);
    await loads.idle();
    const next = turns().slice(4);
    assert.equal(next.length, 4);
    for (const path of next) {
      assert.ok(isMediaPath(path));
      assert.equal(audio.files.encoded(path)?.length, 192);
      assert.equal(audio.files.bitmap(path), null);
    }
    assert.match(art.prints.get(resultPicture(2, true, 0)), /^data:image/);
    s.rerolls++;
    loads.anticipate(s);
    await loads.idle();
    s.phase = 'travel';
    await prepareTrip(art, audio, s);
    assert.equal(turns().length, 8);
    for (const path of next) {
      assert.ok(isMediaPath(path));
      assert.equal(audio.files.encoded(path), null);
      assert.match(art.prints.get(path), /^data:image/);
    }
  } finally {
    loads.dispose();
    art.dispose();
  }
});

void test('a quick pick adopts four in-flight verdicts and lets only one portrait decode at a time', async () => {
  const { media, prints, files } = cardRun();
  await prints.prepare(0);
  await prints.reserve(1);
  assert.equal(media.requests.length, 4);
  media.holdRequests();
  const reserve = prints.reserve(3);
  await setImmediate();
  assert.equal(media.heldRequests, 4);
  assert.equal(media.bitmaps.length, 4);
  media.holdDecodes();
  const paid = prints.prepare(3);
  media.answerRequests();
  await setImmediate();
  const count = media.heldDecodes;
  media.finishDecodes();
  await Promise.all([reserve, paid]);
  assert.equal(count, 1);
  assert.equal(media.requests.length, 8);
  assert.equal(files.cpuBytes, 0);
  assert.match(prints.get(resultPicture(3, true, 0)), /^data:image/);
  prints.dispose();
});

void test('leaving the shop releases both finished and outstanding portrait reservations', async () => {
  const { media, prints, files } = cardRun();
  await prints.prepare(0);
  await prints.reserve(3);
  assert.equal(files.cpuBytes, 32);
  prints.cancelReservation();
  assert.equal(files.cpuBytes, 0);
  media.holdRequests();
  const pending = prints.reserve(3);
  await setImmediate();
  assert.equal(media.heldRequests, 4);
  prints.dispose();
  await pending;
  assert.equal(media.heldRequests, 0);
  assert.equal(files.cpuBytes, 0);
  assert.equal(media.bitmaps.length, 4);
});

void test('a corrupt reserved portrait blocks payment until fresh bytes survive Retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { media, prints, files } = cardRun();
  const cup = resultPicture(3, true, 0);
  const damaged = new Uint8Array(3);
  media.route(cup, damaged, damaged, damaged, fakePicture(512, 512));
  await prints.reserve(3);
  const failed = assert.rejects(prints.prepare(3), /Portrait unavailable/);
  await backoff(t);
  await failed;
  assert.equal(files.cpuBytes, 0);
  await prints.prepare(3);
  assert.equal(media.requested(cup), 4);
  assert.match(prints.get(cup), /^data:image/);
  assert.equal(files.cpuBytes, 0);
  prints.dispose();
});
