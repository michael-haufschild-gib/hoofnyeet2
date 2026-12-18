import type { TestContext } from 'node:test';

/** Let Pixi probe fragment precision without a WebGL context in a node test. */
export function shaderCanvas(t: TestContext) {
  if ('document' in globalThis) return;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({ getContext: () => null }),
    },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'document');
  });
}
