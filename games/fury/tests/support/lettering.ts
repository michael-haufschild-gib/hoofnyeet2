import type { TestContext } from 'node:test';
import { LabelFont } from '../../../../packages/render/src/index';
import { FURY_LETTERS } from '../../src/view/controls/print';

/** Prepare a measuring canvas before the scene installs its own glyph pages. */
export function letteringSurface(t: TestContext) {
  const drawn: string[] = [];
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
    const createElement = () => {
      const context = {
        font: '40px sans-serif',
        // Atlas glyphs and canvas labels measure the same face at different em sizes.
        measureText(text: string) {
          const em = Number(/([\d.]+)px/.exec(this.font)?.[1] ?? 40);
          return {
            width: text.length * (23 / 40) * em,
            actualBoundingBoxAscent: 0.8 * em,
            actualBoundingBoxDescent: 0.2 * em,
          };
        },
        scale() {},
        resetTransform() {},
        clearRect() {},
        strokeText() {},
        fillText(word: string) {
          drawn.push(word);
        },
      };
      return { getContext: (name: string) => (name === '2d' ? context : null) };
    };
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { createElement },
    });
    t.after(() => {
      Reflect.deleteProperty(globalThis, 'document');
    });
  }
  return drawn;
}

/** Pixi lays out real labels against a fixed-width canvas in Node. */
export function letteringCanvas(t: TestContext) {
  const drawn = letteringSurface(t);
  const ink = new LabelFont(FURY_LETTERS, 1);
  t.after(() => ink.dispose());
  return { drawn, ink };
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
