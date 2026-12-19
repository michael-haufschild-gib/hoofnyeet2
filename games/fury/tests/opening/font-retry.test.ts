import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { LOAD_POLICY } from '../../../../packages/assets/src/index';
import { prepareFury } from '../../src/view/context';
import { openingRoom } from './sound-room';

function failedStylesheet(t: TestContext, css: string) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'FontFace');
  const registered: string[][] = [];
  Object.defineProperty(globalThis, 'FontFace', {
    configurable: true,
    value: class {
      readonly family: string;
      readonly style: FontFaceDescriptors;

      constructor(
        family: string,
        _source: ArrayBuffer,
        style: FontFaceDescriptors,
      ) {
        this.family = family;
        this.style = style;
      }
      async load() {
        return this;
      }
    },
  });
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      async load(query: string) {
        if (query === css) throw new Error('Permanent CSS face failure');
        return [];
      },
      add(face: { family: string; style: FontFaceDescriptors }) {
        registered.push([face.family, face.style.weight ?? '']);
      },
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'FontFace', original);
    else Reflect.deleteProperty(globalThis, 'FontFace');
  });
  return registered;
}

for (const [weight, file, range] of [
  [400, 'regular', '400 500'],
  [700, 'semibold', '600 800'],
  [900, 'bold', '900 1000'],
] as const) {
  void test(`a stuck Nunito ${weight} blocks a missing file, recovers on Retry and stays local for the next launch`, async (t) => {
    const { audio } = await openingRoom(t, 128);
    const faces = failedStylesheet(t, weight + ' 16px Nunito');
    const request = globalThis.fetch;
    const path = '/fonts/nunito-' + file + '.woff2';
    let online = false;
    const fontRequests: string[] = [];
    t.mock.timers.enable({ apis: ['setTimeout'] });
    t.mock.method(
      globalThis,
      'fetch',
      async (url: string, init: RequestInit) => {
        if (url.startsWith('/fonts/')) {
          fontRequests.push(url);
          if (!online) return new Response('', { status: 404 });
        }
        return request(url, init);
      },
    );
    const options = { seed: 11 };
    const failed = assert.rejects(
      prepareFury(audio, options),
      /Lettering unavailable/,
    );
    for (const delay of LOAD_POLICY.backoffMs) {
      await setImmediate();
      t.mock.timers.tick(delay);
    }
    await failed;
    assert.deepEqual(faces, []);
    online = true;
    const first = await prepareFury(audio, options);
    first.art.dispose();
    const next = await prepareFury(audio, options);
    next.art.dispose();
    assert.deepEqual(faces, [['Nunito', range]]);
    assert.deepEqual(fontRequests, [path, path, path, path]);
  });
}

void test('a failed Honey icon aborts a slow font request so one Retry can register the missing face', async (t) => {
  const { audio } = await openingRoom(t, 128);
  const faces = failedStylesheet(t, '700 16px Nunito');
  const request = globalThis.fetch;
  let online = false;
  const active: AbortSignal[] = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === '/fonts/nunito-semibold.woff2') {
      assert.ok(init.signal instanceof AbortSignal);
      const signal = init.signal;
      active.push(signal);
      if (!online)
        return new Promise<Response>((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), {
            once: true,
          });
        });
    }
    if (!online && url === '/arcade/gear/honey.webp')
      return new Response('', { status: 404 });
    return request(url, init);
  });
  const options = { seed: 11 };
  const failure = assert.rejects(prepareFury(audio, options), /Illustration/);
  for (const delay of LOAD_POLICY.backoffMs) {
    await setImmediate();
    t.mock.timers.tick(delay);
  }
  await failure;
  assert.deepEqual(
    active.map((signal) => signal.aborted),
    [true],
  );
  online = true;
  const retry = await prepareFury(audio, options);
  retry.art.dispose();
  assert.equal(active.length, 2);
  assert.deepEqual(faces, [['Nunito', '600 800']]);
});
