import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import type { Litter } from '../../src/view/arena/litter';
import type { pictureOf } from '../../src/view/gear/acts';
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

/** Pick the sprite renderer’s texture out of a mixed group of labels, ink and art. */
export function isPaintedSprite(
  child: Litter['view'] | null | undefined,
): child is ReturnType<typeof pictureOf> {
  return (
    !!child &&
    'renderPipeId' in child &&
    child.renderPipeId === 'sprite' &&
    'texture' in child
  );
}
