import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { FuryArt } from '../../src/view/art';

/** Complete in-memory art library. Only the network and bitmap decoder are fake. */
export function theatre(t: TestContext, width = 2048, height = 2048) {
  t.mock.method(globalThis, 'fetch', async () => new Response('sheet'));
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    'createImageBitmap',
  );
  const decoded: FakeBitmap[] = [];
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async () => {
      const sheet = new FakeBitmap(width, height);
      decoded.push(sheet);
      return sheet;
    },
  });
  const art = new FuryArt();
  t.after(() => {
    art.dispose();
    if (original)
      Object.defineProperty(globalThis, 'createImageBitmap', original);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
    assert.equal(decoded.filter((b) => b.open).length, 0);
  });
  return art;
}
