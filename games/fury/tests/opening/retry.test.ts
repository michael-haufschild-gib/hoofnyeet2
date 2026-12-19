import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import { resultPicture } from '../../src/content/coats';
import { prepareTrip } from '../../src/loads';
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
