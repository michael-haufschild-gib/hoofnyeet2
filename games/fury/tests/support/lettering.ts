import type { TestContext } from 'node:test';

/** Pixi lays out real labels against a fixed-width canvas in Node. */
export function letteringCanvas(t: TestContext) {
  if (!('CanvasRenderingContext2D' in globalThis)) {
    Object.defineProperty(globalThis, 'CanvasRenderingContext2D', {
      configurable: true,
      value: { prototype: {} },
    });
    t.after(() => {
      Reflect.deleteProperty(globalThis, 'CanvasRenderingContext2D');
    });
  }
  if (!('document' in globalThis)) {
    const measureText = (text: string) => ({
      width: text.length * 23,
      actualBoundingBoxAscent: 32,
      actualBoundingBoxDescent: 8,
    });
    const createElement = () => ({
      getContext: (name: string) => (name === '2d' ? { measureText } : null),
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { createElement },
    });
    t.after(() => {
      Reflect.deleteProperty(globalThis, 'document');
    });
  }
}

/** Visible text in draw order, skipping stamps and hidden alternates. */
export function posterLines<T extends { visible: boolean }>(
  children: readonly T[],
) {
  return children.filter(
    (child): child is T & { text: string } =>
      child.visible && 'text' in child && typeof child.text === 'string',
  );
}
